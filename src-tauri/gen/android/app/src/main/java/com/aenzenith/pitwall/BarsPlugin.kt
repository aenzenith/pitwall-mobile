package com.aenzenith.pitwall

import android.app.Activity
import android.os.Build
import androidx.core.view.WindowCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class BarsArgs {
    var light: Boolean = false
}

/** The status and navigation bars' icons, by the app's own theme (`bars.rs`): for Rust alone. */
@TauriPlugin
class BarsPlugin(private val host: Activity) : Plugin(host) {
    @Command
    fun set(invoke: Invoke) {
        val light = invoke.parseArgs(BarsArgs::class.java).light
        host.runOnUiThread {
            val window = host.window
            WindowCompat.getInsetsController(window, window.decorView).run {
                isAppearanceLightStatusBars = light
                isAppearanceLightNavigationBars = light
            }
            // The page draws its own ground under the buttons: the system lays no veil over it.
            if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
            invoke.resolve()
        }
    }
}
