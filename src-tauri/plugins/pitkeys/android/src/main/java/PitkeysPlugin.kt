package com.aenzenith.pitkeys

import android.app.Activity
import android.app.KeyguardManager
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.util.Base64
import android.view.WindowManager
import androidx.biometric.BiometricManager.Authenticators
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec

private const val STORE = "AndroidKeyStore"
private const val IV_BYTES = 12

/**
 * How long the act key signs without asking once the user proved themselves. The app's own lock asks
 * at every opening and every return from the background (`unlock`), and that opens the key, so an act
 * inside the app (a server started, a tab written into, a card given) asks nothing more: the user's
 * word, 19 Dec 2026. Twelve hours outlast any one sitting; past them the next act asks once.
 */
private const val ACT_WINDOW = 12 * 60 * 60

private fun ByteArray.encode() = Base64.encodeToString(this, Base64.NO_WRAP)
private fun String.decode() = Base64.decode(this, Base64.NO_WRAP)

/**
 * The news key's wrapping (the phone's notices). Unlike the pairing's, its key needs no fingerprint:
 * the push service unwraps the news key while the phone is locked, with no one to ask. What it
 * guards can ask the Mac for its recent events' project names, and nothing more.
 */
object NewsKey {
    private fun store() = KeyStore.getInstance(STORE).apply { load(null) }

    fun create(alias: String) {
        store().deleteEntry(alias)
        val spec = KeyGenParameterSpec.Builder(
            alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        ).setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build()
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE)
        generator.init(spec)
        generator.generateKey()
    }

    fun wrap(alias: String, plain: ByteArray): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, store().getKey(alias, null))
        require(cipher.iv.size == IV_BYTES)
        return (cipher.iv + cipher.doFinal(plain)).encode()
    }

    /** Whether the wrapping key is still there (a removed pairing deletes it). */
    @JvmStatic
    fun has(alias: String): Boolean = runCatching { store().containsAlias(alias) }.getOrDefault(false)

    /** The news key, or null when its wrapping key is gone or the blob isn't its. */
    @JvmStatic
    fun unwrap(alias: String, blob: String): ByteArray? = try {
        val bytes = blob.decode()
        require(bytes.size >= IV_BYTES + 16)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, store().getKey(alias, null), GCMParameterSpec(128, bytes, 0, IV_BYTES))
        cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES)
    } catch (_: Exception) {
        null
    }
}

@TauriPlugin
class PitkeysPlugin(private val host: Activity) : Plugin(host) {
    // StrongBox key generation can take seconds. Only the prompt needs the UI thread.
    private val worker = Executors.newSingleThreadExecutor()
    private val store by lazy { KeyStore.getInstance(STORE).apply { load(null) } }
    private var prompting = false

    private fun background(invoke: Invoke, action: () -> Unit) {
        worker.execute {
            try {
                action()
            } catch (e: Exception) {
                // Don't forward arguments or provider diagnostics across the bridge: a bare code,
                // which the page turns into a sentence in the user's language.
                invoke.reject("keystore")
            }
        }
    }

    @Command
    fun deviceSecure(invoke: Invoke) {
        invoke.resolveObject(host.getSystemService(KeyguardManager::class.java).isDeviceSecure)
    }

    @Command
    fun secureWindow(invoke: Invoke) {
        host.runOnUiThread {
            val flag = WindowManager.LayoutParams.FLAG_SECURE
            if (invoke.getArgs().getBoolean("on")) host.window.addFlags(flag)
            else host.window.clearFlags(flag)
            invoke.resolve()
        }
    }

    @Suppress("DEPRECATION")
    private fun specification(alias: String, purposes: Int, seconds: Int): KeyGenParameterSpec.Builder {
        store.deleteEntry(alias)
        return KeyGenParameterSpec.Builder(alias, purposes).apply {
            setUserAuthenticationRequired(true)
            if (Build.VERSION.SDK_INT >= 30) {
                setUserAuthenticationParameters(
                    seconds, KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
                )
            } else {
                // On Android 9 and 10 only a biometric can authorize an individual operation.
                setUserAuthenticationValidityDurationSeconds(if (seconds == 0) -1 else seconds)
            }
        }
    }

    @Command
    fun actKeyCreate(invoke: Invoke) = background(invoke) {
        val alias = invoke.getArgs().getString("alias")
        fun generate(strongBox: Boolean): String {
            val spec = specification(alias, KeyProperties.PURPOSE_SIGN, ACT_WINDOW)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .setInvalidatedByBiometricEnrollment(true)
                .setIsStrongBoxBacked(strongBox)
                .build()
            val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE)
            generator.initialize(spec)
            return generator.generateKeyPair().public.encoded.encode()
        }

        val available = host.packageManager.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE)
        // Some devices advertise StrongBox but can't generate this particular key there.
        val key = if (available) runCatching { generate(true) }.getOrElse { generate(false) }
                  else generate(false)
        invoke.resolve(JSObject().put("publicKey", key))
    }

    private fun authenticate(
        invoke: Invoke,
        title: String,
        subtitle: String,
        signature: Signature?,
        success: (BiometricPrompt.AuthenticationResult) -> Unit
    ) {
        host.runOnUiThread {
            // AndroidX keeps one callback per activity. A second prompt would steal the first.
            if (prompting) {
                invoke.reject("busy")
                return@runOnUiThread
            }
            prompting = true
            try {
                val callback = object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        prompting = false
                        background(invoke) { success(result) }
                    }

                    override fun onAuthenticationError(code: Int, message: CharSequence) {
                        prompting = false
                        // Never the system's own words: a code the page can say in its language.
                        when (code) {
                            BiometricPrompt.ERROR_CANCELED, BiometricPrompt.ERROR_USER_CANCELED,
                            BiometricPrompt.ERROR_NEGATIVE_BUTTON, BiometricPrompt.ERROR_TIMEOUT -> invoke.reject("cancelled")
                            BiometricPrompt.ERROR_LOCKOUT, BiometricPrompt.ERROR_LOCKOUT_PERMANENT -> invoke.reject("lockout")
                            BiometricPrompt.ERROR_NO_BIOMETRICS, BiometricPrompt.ERROR_HW_NOT_PRESENT,
                            BiometricPrompt.ERROR_HW_UNAVAILABLE, BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL -> invoke.reject("unavailable")
                            else -> invoke.reject("keystore")
                        }
                    }
                }
                val prompt = BiometricPrompt(host as FragmentActivity, host.mainExecutor, callback)
                val info = BiometricPrompt.PromptInfo.Builder().setTitle(title.ifBlank { "Pitwall" })
                if (subtitle.isNotBlank()) info.setSubtitle(subtitle)
                if (Build.VERSION.SDK_INT >= 30) {
                    info.setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL)
                } else if (signature != null) {
                    info.setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG)
                    info.setNegativeButtonText(host.getString(android.R.string.cancel))
                } else {
                    // AndroidX can fall back to the lock screen for a time-bound key.
                    info.setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK or Authenticators.DEVICE_CREDENTIAL)
                }
                if (signature == null) prompt.authenticate(info.build())
                else prompt.authenticate(info.build(), BiometricPrompt.CryptoObject(signature))
            } catch (e: Exception) {
                prompting = false
                invoke.reject("unavailable")
            }
        }
    }

    /** A key that asks on every use: the act key of a pairing made before the key became time-bound, until the phone pairs again. */
    @Suppress("DEPRECATION")
    private fun everyUse(key: PrivateKey): Boolean = runCatching {
        KeyFactory.getInstance(key.algorithm, STORE).getKeySpec(key, KeyInfo::class.java)
            .userAuthenticationValidityDurationSeconds <= 0
    }.getOrDefault(true)

    @Command
    fun actSign(invoke: Invoke) = background(invoke) {
        val args = invoke.getArgs()
        val key = store.getKey(args.getString("alias"), null) as PrivateKey
        val title = args.getString("title")
        val subtitle = args.getString("subtitle")
        if (everyUse(key)) {
            val signature = Signature.getInstance("SHA256withECDSA")
            signature.initSign(key)
            authenticate(invoke, title, subtitle, signature) { result ->
                // Use the exact operation Android authorized. Signature hashes the act bytes once.
                val signer = requireNotNull(result.cryptoObject?.signature)
                signer.update(args.getString("data").decode())
                invoke.resolve(JSObject().put("signature", signer.sign().encode()))
            }
            return@background
        }
        fun sign() {
            val signer = Signature.getInstance("SHA256withECDSA")
            signer.initSign(key)
            signer.update(args.getString("data").decode())
            invoke.resolve(JSObject().put("signature", signer.sign().encode()))
        }
        try {
            sign()
        } catch (_: UserNotAuthenticatedException) {
            // The window closed (a sitting past ACT_WINDOW): the sheet once, then the same act.
            authenticate(invoke, title, subtitle, null) { sign() }
        }
    }

    @Command
    fun wrapKeyCreate(invoke: Invoke) = background(invoke) {
        val spec = specification(
            invoke.getArgs().getString("alias"),
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT, 300
        ).setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build()
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE)
        generator.init(spec)
        generator.generateKey()
        invoke.resolve()
    }

    private fun crypt(invoke: Invoke, encrypt: Boolean) = background(invoke) {
        val args = invoke.getArgs()
        fun attempt() {
            val key = store.getKey(args.getString("alias"), null)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            if (encrypt) {
                cipher.init(Cipher.ENCRYPT_MODE, key)
                require(cipher.iv.size == IV_BYTES)
                val plain = args.getString("data").decode()
                val sealed = try { cipher.doFinal(plain) } finally { plain.fill(0) }
                invoke.resolve(JSObject().put("blob", (cipher.iv + sealed).encode()))
            } else {
                val blob = args.getString("blob").decode()
                require(blob.size >= IV_BYTES + 16)
                cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, blob, 0, IV_BYTES))
                val plain = cipher.doFinal(blob, IV_BYTES, blob.size - IV_BYTES)
                try { invoke.resolve(JSObject().put("data", plain.encode())) }
                finally { plain.fill(0) }
            }
        }
        try {
            attempt()
        } catch (_: UserNotAuthenticatedException) {
            // One retry only. A bad tag or a permanently invalidated key must fail.
            authenticate(invoke, args.getString("title"), "", null) { attempt() }
        }
    }

    @Command
    fun wrap(invoke: Invoke) = crypt(invoke, true)

    @Command
    fun unwrap(invoke: Invoke) = crypt(invoke, false)

    // The app's own lock: the sheet every time the app opens, whatever a time-bound key's window
    // says after the phone itself was unlocked. Its success also opens the wrap key's window.
    @Command
    fun unlock(invoke: Invoke) = background(invoke) {
        authenticate(invoke, invoke.getArgs().getString("title"), "", null) { invoke.resolve() }
    }

    @Command
    fun newsKeyCreate(invoke: Invoke) = background(invoke) {
        NewsKey.create(invoke.getArgs().getString("alias"))
        invoke.resolve()
    }

    @Command
    fun newsWrap(invoke: Invoke) = background(invoke) {
        val args = invoke.getArgs()
        val plain = args.getString("data").decode()
        val blob = try { NewsKey.wrap(args.getString("alias"), plain) } finally { plain.fill(0) }
        invoke.resolve(JSObject().put("blob", blob))
    }

    @Command
    fun deleteKeys(invoke: Invoke) = background(invoke) {
        val prefix = invoke.getArgs().getString("prefix")
        require(prefix.isNotEmpty())
        store.aliases().toList().filter { it.startsWith(prefix) }.forEach(store::deleteEntry)
        invoke.resolve()
    }
}
