package com.aenzenith.pitupdate

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

@InvokeArg
class DownloadArgs {
    var version: String = ""
    var apk: String = ""
    var size: Long = 0
    var sha256: String = ""
    var code: Long = 0
    lateinit var channel: Channel
}

@InvokeArg
class InstallArgs {
    var quiet: Boolean = false
    /** The words of the notice that tells the update is in, in the language the app speaks now:
     *  the new version says it, and has none of its own words yet when it first starts. */
    var title: String = ""
    var body: String = ""
    var channel: String = ""
}

/**
 * The app's own updates, without a store. `manifest` asks GitHub's API for the newest release of
 * `aenzenith/pitwall-mobile` and gives the page what it says of it: the version its tag names, and
 * that version's APK with its size and the SHA-256 GitHub took of it as it was uploaded, so a release
 * needs nothing beside its APK; `download` fetches that APK into the app's cache, telling the page `{got, size}` as it comes, and keeps it only once
 * its size and SHA-256 are the file's, its package is this app's, its version is the one named and
 * newer than this one, and it is signed with this app's own key; `install` hands that file to
 * Android's `PackageInstaller` and tells the page through the `install` event what Android did with
 * it: `confirm` (its dialog is up), `cancelled`, `failed` or `done` (an update of the app itself ends
 * its process, so `done` is rarely heard).
 *
 * Both addresses are fixed here and nothing the page gives names a host: only GitHub's own hosts
 * are followed, over HTTPS, and nothing but a plain User-Agent goes with a request. Android itself
 * refuses an update signed with another key; the checks here only say so before the installer is
 * asked, in words the page can tell.
 */
// `notifications`: the notice that says an update is in needs Android's leave to post (13 on).
@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")])
class PitupdatePlugin(private val activity: Activity) : Plugin(activity) {
    private class Fail(val code: String) : Exception(code)

    /** The APK `download` kept, as it was checked. */
    private class Verified(val file: File, val size: Long, val sha256: String, val stamp: Long, val code: Long)

    private val pool = Executors.newCachedThreadPool()
    private val lock = Any()
    private var downloading = false
    private var starting = false
    @Volatile private var cancelled = false
    @Volatile private var connection: HttpURLConnection? = null
    private var installing: Int? = null
    // The dialog of the session `installing`, held while Pitwall isn't in front: Android starts no
    // activity for an app in the background and says nothing of it, so it is put up on the return.
    private var held: Intent? = null
    // Whether that session's dialog was put up and its answer hasn't come yet.
    private var asked = false
    private val main = Handler(Looper.getMainLooper())
    private var verified: Verified? = null
    private var listening = false

    private val pm: PackageManager get() = activity.packageManager
    private val own: String get() = activity.packageName

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
            val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
            // Only the session this plugin committed last; the receiver is not exported, so only
            // the PendingIntent made below reaches it.
            if (synchronized(lock) { installing } != id) return
            when (status) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    val confirm = if (Build.VERSION.SDK_INT >= 33) {
                        intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                    } else {
                        @Suppress("DEPRECATION")
                        intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                    }
                    if (confirm == null) {
                        abandon(id)
                        tell("failed", status)
                        return
                    }
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    synchronized(lock) { held = confirm }
                    if (inFront()) ask(id)
                }
                PackageInstaller.STATUS_SUCCESS -> {
                    finished(id)
                    tell("done", status)
                }
                PackageInstaller.STATUS_FAILURE_ABORTED -> {
                    finished(id)
                    Replaced.forget(context)
                    tell("cancelled", status)
                }
                else -> {
                    finished(id)
                    Replaced.forget(context)
                    tell("failed", status)
                }
            }
        }
    }

    override fun load(webView: WebView) {
        super.load(webView)
        // A run of the app starts its update afresh: a session an earlier run left waiting (its
        // answer lost with that process) is given up, and a notice it expected for another
        // version than this one is forgotten, so a later install by hand isn't taken for it.
        runCatching {
            val installer = pm.packageInstaller
            installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        }
        Replaced.settle(activity, ownCode())
        // Not exported on every Android: before 13, the compat call guards it with a permission
        // of the app's own signature, so no other app can hand it a dialog to start.
        ContextCompat.registerReceiver(activity, receiver, IntentFilter(ACTION), ContextCompat.RECEIVER_NOT_EXPORTED)
        listening = true
    }

    /**
     * Back in front: a dialog held while Pitwall was behind is put up now. One that was up and
     * went without an answer (Android 15 closes it when it goes behind, and tells nothing) gives
     * the Install button back after a moment, once neither an answer nor the update's end came:
     * the session stays until the next Install gives it up.
     */
    override fun onResume(activity: AppCompatActivity) {
        val id = synchronized(lock) { installing } ?: return
        if (synchronized(lock) { held } != null) {
            ask(id)
            return
        }
        if (!synchronized(lock) { asked }) return
        main.postDelayed({
            if (!inFront()) return@postDelayed
            val still = synchronized(lock) { installing == id && asked && held == null }
            if (!still) return@postDelayed
            if (runCatching { pm.packageInstaller.getSessionInfo(id) }.getOrNull() == null) {
                finished(id)
                Replaced.forget(this.activity)
                tell("cancelled", PackageInstaller.STATUS_FAILURE_ABORTED)
            } else {
                synchronized(lock) { asked = false }
                tell("waiting", PackageInstaller.STATUS_PENDING_USER_ACTION)
            }
        }, SETTLE_MS)
    }

    /** Puts up the held dialog of session `id`, if it is still the one waiting. */
    private fun ask(id: Int) {
        val confirm = synchronized(lock) {
            if (installing != id) null else held.also { held = null }
        } ?: return
        try {
            activity.startActivity(confirm)
            synchronized(lock) { if (installing == id) asked = true }
            tell("confirm", PackageInstaller.STATUS_PENDING_USER_ACTION)
        } catch (e: Exception) {
            abandon(id)
            tell("failed", PackageInstaller.STATUS_FAILURE)
        }
    }

    private fun inFront(): Boolean =
        (activity as? AppCompatActivity)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) != false

    override fun onDestroy(activity: AppCompatActivity) {
        if (listening) {
            listening = false
            try {
                this.activity.unregisterReceiver(receiver)
            } catch (e: Exception) {
            }
        }
    }

    @Command
    fun installed(invoke: Invoke) {
        val info = pm.getPackageInfo(own, 0)
        val out = JSObject()
        out.put("name", info.versionName ?: "")
        out.put("code", info.longVersionCode)
        invoke.resolve(out)
    }

    @Command
    fun manifest(invoke: Invoke) {
        pool.execute {
            try {
                val text = fetch(MANIFEST, false) { http -> readText(http, MANIFEST_MAX) }
                // A release without its APK yet (one still being put up) has nothing newer to give.
                val latest = fromRelease(text) ?: throw Fail("notFound")
                val out = JSObject()
                out.put("text", latest.toString())
                invoke.resolve(out)
            } catch (f: Fail) {
                invoke.reject(f.code, f.code)
            } catch (e: Exception) {
                invoke.reject("network", "network")
            }
        }
    }

    @Command
    fun download(invoke: Invoke) {
        val args = try {
            invoke.parseArgs(DownloadArgs::class.java)
        } catch (e: Exception) {
            invoke.reject("package", "package")
            return
        }
        val free = synchronized(lock) {
            if (downloading || starting) {
                false
            } else {
                downloading = true
                cancelled = false
                true
            }
        }
        if (!free) {
            invoke.reject("busy", "busy")
            return
        }
        pool.execute {
            try {
                fetchApk(args)
                val out = JSObject()
                out.put("ok", true)
                invoke.resolve(out)
            } catch (f: Fail) {
                invoke.reject(f.code, f.code)
            } catch (e: IOException) {
                invoke.reject(if (cancelled) "cancelled" else "network", if (cancelled) "cancelled" else "network")
            } catch (e: Exception) {
                invoke.reject("package", "package")
            } finally {
                connection = null
                synchronized(lock) { downloading = false }
            }
        }
    }

    @Command
    fun cancel(invoke: Invoke) {
        cancelled = true
        // A read waiting on the network ends at once rather than at its timeout.
        try {
            connection?.disconnect()
        } catch (e: Exception) {
        }
        invoke.resolve()
    }

    @Command
    fun canInstall(invoke: Invoke) {
        val out = JSObject()
        out.put("ok", pm.canRequestPackageInstalls())
        invoke.resolve(out)
    }

    @Command
    fun openInstallSettings(invoke: Invoke) {
        val pkg = Uri.parse("package:$own")
        try {
            activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, pkg))
        } catch (e: ActivityNotFoundException) {
            // A system without the per-app page: the app's own page holds the same switch.
            try {
                activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg))
            } catch (e: Exception) {
                invoke.reject("installer", "installer")
                return
            }
        }
        invoke.resolve()
    }

    @Command
    fun install(invoke: Invoke) {
        val args = try {
            invoke.parseArgs(InstallArgs::class.java)
        } catch (e: Exception) {
            InstallArgs()
        }
        val ready = synchronized(lock) {
            if (downloading || starting) {
                invoke.reject("busy", "busy")
                return
            }
            val kept = verified
            if (kept == null) {
                invoke.reject("noFile", "noFile")
                return
            }
            starting = true
            kept
        }
        pool.execute {
            var id = -1
            try {
                if (!ready.file.isFile || ready.file.length() != ready.size || ready.file.lastModified() != ready.stamp) {
                    throw Fail("noFile")
                }
                if (ready.code <= ownCode()) throw Fail("older")
                val installer = pm.packageInstaller
                // A session committed before and never answered (its dialog dismissed unseen) is
                // given up: the user is asking again. It stops being the one followed first, so
                // the end Android reports for it doesn't reach the page as this install's.
                synchronized(lock) {
                    installing.also {
                        installing = null
                        held = null
                        asked = false
                    }
                }?.let { old -> runCatching { installer.abandonSession(old) } }
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                params.setAppPackageName(own)
                params.setSize(ready.size)
                params.setInstallReason(PackageManager.INSTALL_REASON_USER)
                if (Build.VERSION.SDK_INT >= 31) {
                    params.setRequireUserAction(
                        if (args.quiet) {
                            PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED
                        } else {
                            PackageInstaller.SessionParams.USER_ACTION_REQUIRED
                        },
                    )
                }
                id = installer.createSession(params)
                installer.openSession(id).use { session ->
                    // The bytes written are hashed as they go: what reaches the installer is the
                    // file `download` checked, whatever happened to the cache since.
                    val digest = MessageDigest.getInstance("SHA-256")
                    session.openWrite("base.apk", 0, ready.size).use { out ->
                        FileInputStream(ready.file).use { input ->
                            val buffer = ByteArray(BUFFER)
                            while (true) {
                                val n = input.read(buffer)
                                if (n < 0) break
                                digest.update(buffer, 0, n)
                                out.write(buffer, 0, n)
                            }
                        }
                        session.fsync(out)
                    }
                    if (hex(digest.digest()) != ready.sha256) throw Fail("hash")
                    val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                    val pending = PendingIntent.getBroadcast(
                        activity,
                        id,
                        Intent(ACTION).setPackage(own),
                        PendingIntent.FLAG_UPDATE_CURRENT or mutable,
                    )
                    synchronized(lock) {
                        installing = id
                        held = null
                        asked = false
                    }
                    // Written before the commit: the new version, started by nothing, reads it as
                    // Android tells it it replaced this one (`Replaced`), and says it is in.
                    Replaced.expect(activity, ready.code, args.title, args.body, args.channel)
                    session.commit(pending.intentSender)
                }
                val out = JSObject()
                out.put("ok", true)
                invoke.resolve(out)
            } catch (f: Fail) {
                abandon(id)
                invoke.reject(f.code, f.code)
            } catch (e: Exception) {
                abandon(id)
                invoke.reject("installer", "installer")
            } finally {
                synchronized(lock) { starting = false }
            }
        }
    }

    @Command
    fun forget(invoke: Invoke) {
        val free = synchronized(lock) {
            if (downloading || starting) {
                false
            } else {
                verified = null
                true
            }
        }
        if (!free) {
            invoke.reject("busy", "busy")
            return
        }
        File(activity.cacheDir, DIR).deleteRecursively()
        invoke.resolve()
    }

    private fun tell(status: String, code: Int) {
        val payload = JSObject()
        payload.put("status", status)
        payload.put("code", code)
        trigger("install", payload)
    }

    private fun finished(id: Int) {
        synchronized(lock) {
            if (installing == id) {
                installing = null
                held = null
                asked = false
            }
        }
    }

    private fun abandon(id: Int) {
        if (id < 0) return
        runCatching { pm.packageInstaller.abandonSession(id) }
        finished(id)
        Replaced.forget(activity)
    }

    private fun ownCode(): Long = pm.getPackageInfo(own, 0).longVersionCode

    private fun fetchApk(args: DownloadArgs) {
        val version = args.version
        val parts = VERSION.matchEntire(version)?.groupValues ?: throw Fail("package")
        val major = parts[1].toLong()
        val minor = parts[2].toLong()
        val patch = parts[3].toLong()
        // Android's version code is made from the name as the release script makes it.
        if (minor > 999 || patch > 999 || args.code != major * 1_000_000 + minor * 1_000 + patch) throw Fail("package")
        if (args.apk != "Pitwall-$version-arm64.apk" || !APK.matches(args.apk)) throw Fail("package")
        if (!SHA256.matches(args.sha256)) throw Fail("package")
        if (args.size <= 0) throw Fail("package")
        if (args.size > APK_MAX) throw Fail("tooBig")
        if (args.code <= ownCode()) throw Fail("older")
        val sha256 = args.sha256.lowercase()

        val dir = File(activity.cacheDir, DIR)
        synchronized(lock) { verified = null }
        dir.deleteRecursively()
        if (!dir.mkdirs()) throw Fail("space")
        if (dir.usableSpace < args.size + SPARE) throw Fail("space")
        val part = File(dir, "pitwall.apk.part")
        try {
            val digest = MessageDigest.getInstance("SHA-256")
            var got = 0L
            fetch(RELEASES + "v" + version + "/" + args.apk, true) { http ->
                if (http.contentLengthLong > args.size) throw Fail("tooBig")
                http.inputStream.use { input ->
                    FileOutputStream(part).use { out ->
                        val buffer = ByteArray(BUFFER)
                        var told = 0L
                        progress(args.channel, 0, args.size)
                        while (true) {
                            if (cancelled) throw Fail("cancelled")
                            val n = input.read(buffer)
                            if (n < 0) break
                            got += n
                            if (got > args.size) throw Fail("tooBig")
                            digest.update(buffer, 0, n)
                            out.write(buffer, 0, n)
                            val now = SystemClock.elapsedRealtime()
                            if (now - told >= PROGRESS_MS) {
                                told = now
                                progress(args.channel, got, args.size)
                            }
                        }
                        out.fd.sync()
                    }
                }
            }
            if (cancelled) throw Fail("cancelled")
            progress(args.channel, got, args.size)
            if (got != args.size || hex(digest.digest()) != sha256) throw Fail("hash")
            check(part, args.code)
            val apk = File(dir, "pitwall.apk")
            if (!part.renameTo(apk)) throw Fail("space")
            synchronized(lock) { verified = Verified(apk, args.size, sha256, apk.lastModified(), args.code) }
        } catch (e: Exception) {
            part.delete()
            throw e
        }
    }

    /** The archive is this app, at the version named, newer than this one, signed with its key. */
    private fun check(file: File, code: Long) {
        val theirs = archive(file) ?: throw Fail("package")
        if (theirs.packageName != own || theirs.longVersionCode != code) throw Fail("package")
        if (code <= ownCode()) throw Fail("older")
        val mine = pm.getPackageInfo(own, PackageManager.GET_SIGNING_CERTIFICATES)
        if (!sameSigner(mine, theirs, file)) throw Fail("signer")
    }

    private fun archive(file: File): PackageInfo? =
        pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNING_CERTIFICATES)

    /**
     * Whether the archive is signed as this app is. With one signer (Pitwall's case), the archive's
     * history of signing certificates must hold every certificate of the installed app's: the same
     * key, or a later one the installed app's key rotated to (APK Signature Scheme v3 makes each
     * step of that history signed by the key before it, so no other key can claim ours), which is
     * what Android itself lets update the app. With several signers the two sets must be equal.
     * Where the archive's signing info isn't given (an Android 9 that leaves it out of an archive),
     * its signatures are compared with the app's own, which must then be the same set.
     */
    private fun sameSigner(mine: PackageInfo, theirs: PackageInfo, file: File): Boolean {
        val ours = mine.signingInfo ?: return false
        val oursHistory = certs(ours.signingCertificateHistory)
        val oursCurrent = certs(ours.apkContentsSigners)
        val signing = theirs.signingInfo
        if (signing != null) {
            if (ours.hasMultipleSigners() || signing.hasMultipleSigners()) {
                return ours.hasMultipleSigners() && signing.hasMultipleSigners() &&
                    oursCurrent.isNotEmpty() && oursCurrent == certs(signing.apkContentsSigners)
            }
            val history = certs(signing.signingCertificateHistory)
            return oursHistory.isNotEmpty() && history.containsAll(oursHistory)
        }
        @Suppress("DEPRECATION")
        val old = pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNATURES)?.signatures
        val theirsOld = certs(old)
        return oursCurrent.isNotEmpty() && theirsOld == oursCurrent
    }

    private fun certs(list: Array<Signature>?): Set<String> =
        list?.map { hex(MessageDigest.getInstance("SHA-256").digest(it.toByteArray())) }?.toSet() ?: emptySet()

    private fun progress(channel: Channel, got: Long, size: Long) {
        val frame = JSObject()
        frame.put("got", got)
        frame.put("size", size)
        try {
            channel.send(frame)
        } catch (e: Exception) {
        }
    }

    /**
     * One GET, its redirects followed here, each to HTTPS on GitHub's own hosts alone. A status but
     * 200 is a fixed code; nothing of the server's answer goes to the page. Only the APK's download
     * (`apk`) is the one `cancel` reaches.
     */
    /**
     * The manifest the page reads, from GitHub's word on a release: its tag `v<version>` (a draft or
     * a prerelease is none), the file `Pitwall-<version>-arm64.apk` among its uploaded assets, that
     * file's size and its `sha256:` digest. The version code is the release script's, made from the
     * version. Anything else makes no manifest.
     */
    private fun fromRelease(text: String): JSONObject? {
        val release = JSONObject(text)
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) return null
        val tag = release.optString("tag_name")
        if (!tag.startsWith("v")) return null
        val version = tag.substring(1)
        val parts = VERSION.matchEntire(version)?.groupValues ?: return null
        val code = parts[1].toLong() * 1_000_000 + parts[2].toLong() * 1_000 + parts[3].toLong()
        val name = "Pitwall-$version-arm64.apk"
        val assets = release.optJSONArray("assets") ?: return null
        for (i in 0 until assets.length()) {
            val asset = assets.optJSONObject(i) ?: continue
            if (asset.optString("name") != name || asset.optString("state") != "uploaded") continue
            val digest = asset.optString("digest")
            if (!digest.startsWith("sha256:")) return null
            val sha256 = digest.removePrefix("sha256:")
            val size = asset.optLong("size", -1)
            if (!SHA256.matches(sha256) || size <= 0) return null
            return JSONObject()
                .put("version", version)
                .put("code", code)
                .put("apk", name)
                .put("size", size)
                .put("sha256", sha256.lowercase())
        }
        return null
    }

    private fun <T> fetch(start: String, apk: Boolean, read: (HttpURLConnection) -> T): T {
        var url = URL(start)
        for (hop in 0..HOPS) {
            if (!allowed(url)) throw Fail("network")
            if (apk && cancelled) throw Fail("cancelled")
            val http = url.openConnection() as HttpURLConnection
            http.instanceFollowRedirects = false
            http.useCaches = false
            http.connectTimeout = TIMEOUT_MS
            http.readTimeout = TIMEOUT_MS
            http.setRequestProperty("User-Agent", "Pitwall-Android")
            // The size told is the file's own, never a compressed one.
            http.setRequestProperty("Accept-Encoding", "identity")
            if (!apk) {
                http.setRequestProperty("Accept", "application/vnd.github+json")
                http.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
            }
            if (apk) connection = http
            try {
                val status = http.responseCode
                when (status) {
                    HttpURLConnection.HTTP_OK -> return read(http)
                    301, 302, 303, 307, 308 -> {
                        val location = http.getHeaderField("Location") ?: throw Fail("network")
                        url = URL(url, location)
                    }
                    HttpURLConnection.HTTP_NOT_FOUND -> throw Fail("notFound")
                    else -> throw Fail("network")
                }
            } catch (f: Fail) {
                throw f
            } catch (e: IOException) {
                throw if (apk && cancelled) Fail("cancelled") else Fail("network")
            } finally {
                http.disconnect()
            }
        }
        throw Fail("network")
    }

    private fun readText(http: HttpURLConnection, max: Int): String {
        if (http.contentLengthLong > max) throw Fail("tooBig")
        val bytes = http.inputStream.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8 * 1024)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                out.write(buffer, 0, n)
                if (out.size() > max) throw Fail("tooBig")
            }
            out.toByteArray()
        }
        return String(bytes, Charsets.UTF_8)
    }

    private fun allowed(url: URL): Boolean =
        url.protocol == "https" && url.userInfo == null && (url.port == -1 || url.port == 443) &&
            url.host.lowercase() in HOSTS

    companion object {
        private const val MANIFEST = "https://api.github.com/repos/aenzenith/pitwall-mobile/releases/latest"
        private const val RELEASES = "https://github.com/aenzenith/pitwall-mobile/releases/download/"
        private val HOSTS = setOf("api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
        private const val ACTION = "com.aenzenith.pitupdate.INSTALLED"
        private const val DIR = "update"
        private const val HOPS = 5
        private const val TIMEOUT_MS = 15_000
        // A release's whole entry, its notes too.
        private const val MANIFEST_MAX = 512 * 1024
        private const val APK_MAX = 200L * 1024 * 1024
        /** Room left on the disk beside the APK. */
        private const val SPARE = 16L * 1024 * 1024
        private const val BUFFER = 64 * 1024
        private const val PROGRESS_MS = 250L
        // How long a return waits for a dialog's answer (or the update's end) before it gives the
        // Install button back.
        private const val SETTLE_MS = 1_500L
        private val VERSION = Regex("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$")
        private val APK = Regex("^Pitwall-\\d+\\.\\d+\\.\\d+-arm64\\.apk$")
        private val SHA256 = Regex("^[0-9a-fA-F]{64}$")

        private fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }
    }
}
