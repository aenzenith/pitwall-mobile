package com.aenzenith.pitcanvas

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Message
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebMessage
import android.webkit.WebMessagePort
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayInputStream
import java.io.SequenceInputStream
import kotlin.math.roundToInt
import org.json.JSONObject

@InvokeArg
class OpenArgs {
    /** The word the Mac gave for the page (`canvas.get`). */
    lateinit var page: String
    lateinit var onEvent: Channel
}

/** Where the canvas stands, in the app page's own pixels. */
@InvokeArg
class PlaceArgs {
    var x: Double = 0.0
    var y: Double = 0.0
    var width: Double = 0.0
    var height: Double = 0.0
    var visible: Boolean = false
}

@InvokeArg
class SayArgs {
    lateinit var message: String
}

@InvokeArg
class LinkArgs {
    lateinit var url: String
}

/**
 * A canvas: a page an agent wrote, in a web view of its own over the app's page. The app's bridge is
 * not in it, and nothing here gives it another way in. Its bytes come from the Mac over the app's
 * line; the web's own parts (fonts, libraries) from the few hosts the desktop lets a canvas have;
 * every other address is refused, whoever asks. It runs under the desktop's policy, with no origin,
 * storage, files, permissions, dialogs or windows. What it says is told to the app's page as it came:
 * a board or a link pressed, or how far it scrolled. A link opens in the browser only by the app's
 * own button (`link`). It goes when the app leaves the screen: nothing of a stranger's page runs then.
 */
@TauriPlugin
class PitcanvasPlugin(private val activity: Activity) : Plugin(activity) {
    private class Shown(val view: WebView, val frame: FrameLayout, val page: String, val events: Channel) {
        var port: WebMessagePort? = null
        var ready = false
        /** Drawn once: it is never seen before. */
        var drawn = false
        var wanted = false
    }

    private var app: WebView? = null
    private var shown: Shown? = null
    private var stopped = false
    private val inject by lazy { asset("inject.js") }
    private val frames by lazy { asset("frames.js") }

    private fun asset(name: String): String = activity.assets.open("pitcanvas/$name").bufferedReader().use { it.readText() }

    override fun load(webView: WebView) {
        app = webView
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Command
    fun open(invoke: Invoke) {
        val args = invoke.parseArgs(OpenArgs::class.java)
        activity.runOnUiThread {
            val app = app
            val parent = app?.parent as? ViewGroup
            if (app == null || parent == null || stopped) return@runOnUiThread invoke.reject("hidden")
            if (!args.page.matches(WORD)) return@runOnUiThread invoke.reject("bad")
            // Without it a frame the canvas makes itself would run before anything of ours.
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return@runOnUiThread invoke.reject("old")
            // A profile of its own is a renderer of its own: a page whose script never ends, or that
            // eats the memory, holds up and takes down itself, never the app's page.
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) return@runOnUiThread invoke.reject("old")
            drop()
            val view = WebView(activity)
            WebViewCompat.setProfile(view, ProfileStore.getInstance().getOrCreateProfile(PROFILE).name)
            val frame = FrameLayout(activity)
            val next = Shown(view, frame, args.page, args.onEvent)
            settle(view)
            view.webViewClient = Client(next)
            view.webChromeClient = Chrome
            WebViewCompat.addDocumentStartJavaScript(view, frames, setOf("*"))
            frame.visibility = View.INVISIBLE
            frame.addView(view, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            parent.addView(frame, ViewGroup.LayoutParams(0, 0))
            shown = next
            view.loadUrl("$BASE/${args.page}/")
            invoke.resolve()
        }
    }

    @Command
    fun place(invoke: Invoke) {
        val args = invoke.parseArgs(PlaceArgs::class.java)
        activity.runOnUiThread {
            shown?.let { put(it, args) }
            invoke.resolve()
        }
    }

    private fun put(on: Shown, args: PlaceArgs) {
        val app = app ?: return
        val scale = activity.resources.displayMetrics.density
        val at = on.frame.layoutParams
        at.width = (args.width * scale).roundToInt().coerceIn(0, app.width)
        at.height = (args.height * scale).roundToInt().coerceIn(0, app.height)
        on.frame.layoutParams = at
        on.frame.translationX = app.x + (args.x * scale).toFloat()
        on.frame.translationY = app.y + (args.y * scale).toFloat()
        on.wanted = args.visible
        look(on)
    }

    private fun look(on: Shown) {
        on.frame.visibility = if (on.wanted && on.drawn) View.VISIBLE else View.INVISIBLE
        if (on.frame.visibility != View.VISIBLE && on.view.hasFocus()) app?.requestFocus()
    }

    /** A word for the canvas: its boards to mark, one to go to, or where it was scrolled to. */
    @Command
    fun say(invoke: Invoke) {
        val args = invoke.parseArgs(SayArgs::class.java)
        activity.runOnUiThread {
            shown?.takeIf { it.ready }?.port?.postMessage(WebMessage(args.message))
            invoke.resolve()
        }
    }

    @Command
    fun close(invoke: Invoke) {
        activity.runOnUiThread {
            drop()
            invoke.resolve()
        }
    }

    /** The app's own button was pressed under a link of the canvas: a web address, in the browser. */
    @Command
    fun link(invoke: Invoke) {
        val uri = Uri.parse(invoke.parseArgs(LinkArgs::class.java).url)
        if ((uri.scheme != "https" && uri.scheme != "http") || uri.host.isNullOrEmpty()) return invoke.reject("bad")
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
            invoke.resolve()
        } catch (e: Exception) {
            invoke.reject("none")
        }
    }

    override fun onRestart(activity: AppCompatActivity) {
        stopped = false
    }

    override fun onResume(activity: AppCompatActivity) {
        stopped = false
    }

    override fun onStop(activity: AppCompatActivity) {
        stopped = true
        end("hidden")
    }

    override fun onDestroy(activity: AppCompatActivity) {
        drop()
    }

    /** The canvas goes, and the app's page is told why. */
    private fun end(why: String) {
        val gone = shown ?: return
        drop()
        tell(gone, JSObject().put("t", "closed").put("why", why))
    }

    private fun drop() {
        val gone = shown ?: return
        shown = null
        gone.port?.close()
        (gone.frame.parent as? ViewGroup)?.removeView(gone.frame)
        gone.frame.removeAllViews()
        gone.view.stopLoading()
        gone.view.destroy()
    }

    private fun tell(to: Shown, event: JSONObject) {
        to.events.send(JSObject.fromJSONObject(event))
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun settle(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            domStorageEnabled = false
            databaseEnabled = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            setGeolocationEnabled(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
            safeBrowsingEnabled = false
            // A page made for a wide screen shows whole, and is pinched nearer.
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = 100
        }
        ProfileStore.getInstance().getProfile(PROFILE)?.cookieManager?.setAcceptCookie(false)
        view.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        view.setDownloadListener { _, _, _, _, _ -> }
    }

    /** Hands the canvas its port; once more when the page never took the first. */
    private fun connect(on: Shown) {
        if (on !== shown || on.ready) return
        on.port?.close()
        val (ours, theirs) = on.view.createWebMessageChannel()
        on.port = ours
        ours.setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
            override fun onMessage(port: WebMessagePort, message: WebMessage) {
                if (on !== shown || port !== on.port) return
                val text = message.data ?: return
                if (text.length > SAID_MAX) return
                val said = try {
                    JSONObject(text)
                } catch (e: Exception) {
                    return
                }
                if (said.optString("t") == "ready") on.ready = true
                tell(on, said)
            }
        })
        on.view.postWebMessage(WebMessage(PORT, arrayOf(theirs)), Uri.parse("*"))
    }

    private inner class Client(private val on: Shown) : WebViewClient() {
        /** The canvas goes nowhere: not to a link, nor to its own address again. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true

        // On a thread of the web view's own.
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val url = request.url
            val get = request.method == "GET" && url.scheme == "https" && (url.port == -1 || url.port == 443) && url.userInfo == null
            if (get && url.host == HOST) return own(url)
            // Its libraries and fonts, never as the page itself.
            if (get && !request.isForMainFrame && url.host in WEB) return null
            return refused(403)
        }

        private fun own(url: Uri): WebResourceResponse {
            val parts = (url.encodedPath ?: "").removePrefix("/").split("/", limit = 2)
            if (parts.size != 2 || parts[0] != on.page) return refused(404)
            val path = parts[1]
            val first = Pages.piece(on.page, path, 0)
            if (first == null) {
                if (path.isEmpty()) activity.runOnUiThread { if (on === shown) end("gone") }
                return refused(404)
            }
            val body = PieceStream(on.page, path, first)
            if (path.isNotEmpty()) return WebResourceResponse(first.kind, null, 200, "OK", HEADERS, body)
            val head = "<!doctype html><script>$inject</script>".toByteArray()
            return WebResourceResponse("text/html", "utf-8", 200, "OK", HEADERS, SequenceInputStream(ByteArrayInputStream(head), body))
        }

        override fun onPageCommitVisible(view: WebView, url: String) {
            if (on !== shown) return
            on.drawn = true
            look(on)
            connect(on)
            tell(on, JSObject().put("t", "drawn"))
        }

        override fun onPageFinished(view: WebView, url: String) = connect(on)

        /** Too big or broken for the phone: the canvas goes, the app stays. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (on === shown) end("died") else view.destroy()
            return true
        }
    }

    /** Whatever the canvas asks of the user or the phone is turned down without a word. */
    private object Chrome : WebChromeClient() {
        override fun onJsAlert(view: WebView, url: String, message: String?, result: JsResult): Boolean = no(result)
        override fun onJsConfirm(view: WebView, url: String, message: String?, result: JsResult): Boolean = no(result)
        override fun onJsBeforeUnload(view: WebView, url: String, message: String?, result: JsResult): Boolean {
            result.confirm()
            return true
        }
        override fun onJsPrompt(view: WebView, url: String, message: String?, value: String?, result: JsPromptResult): Boolean = no(result)
        override fun onCreateWindow(view: WebView, dialog: Boolean, gesture: Boolean, message: Message): Boolean = false
        override fun onPermissionRequest(request: PermissionRequest) = request.deny()
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) = callback.invoke(origin, false, false)

        private fun no(result: JsResult): Boolean {
            result.cancel()
            return true
        }
    }

    private companion object {
        /** A name no one can own (RFC 2606): what isn't answered here is answered nowhere. */
        const val HOST = "pitwall-canvas.invalid"
        const val BASE = "https://$HOST"
        const val PORT = "pitwall-port"
        const val PROFILE = "canvas"
        /** What a word of the canvas's may weigh. */
        const val SAID_MAX = 4096
        val WORD = Regex("[0-9a-f]{32}")
        val WEB = setOf("fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com", "cdn.jsdelivr.net")
        private const val LIBRARIES = "https://unpkg.com https://cdn.jsdelivr.net"

        /** The desktop's own policy (`policy` in its `src-tauri/src/canvas.rs`): a change there comes here. */
        private const val POLICY = "sandbox allow-scripts; default-src 'none'; " +
            "script-src 'unsafe-inline' 'unsafe-eval' data: blob: $BASE $LIBRARIES; " +
            "style-src 'unsafe-inline' $BASE https://fonts.googleapis.com $LIBRARIES; " +
            "font-src data: $BASE https://fonts.gstatic.com $LIBRARIES; " +
            "img-src data: blob: $BASE; media-src data: blob: $BASE; worker-src blob:; " +
            "connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"

        val HEADERS = mapOf(
            "Content-Security-Policy" to POLICY,
            "X-Content-Type-Options" to "nosniff",
            "Referrer-Policy" to "no-referrer",
            "Cache-Control" to "no-store",
            "X-DNS-Prefetch-Control" to "off",
            // The canvas has no origin: a font or a module of its folder is another's to it.
            "Access-Control-Allow-Origin" to "*",
        )

        fun refused(status: Int) = WebResourceResponse("text/plain", "utf-8", status, "No", HEADERS, ByteArrayInputStream(ByteArray(0)))
    }
}
