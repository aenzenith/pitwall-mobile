package com.aenzenith.pitwall

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.pm.PackageManager
import android.os.Build
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.aenzenith.pitkeys.NewsKey
import org.unifiedpush.android.connector.UnifiedPush
import java.util.concurrent.Executors

/**
 * The phone's notices, for Rust alone (`push.rs`): no capability lets the page reach it. The
 * push address leaves this plugin only through `endpoint`, which Rust hands to the Mac in a signed
 * `push.set`.
 */
@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")])
class PushPlugin(private val host: Activity) : Plugin(host) {
    private val worker = Executors.newSingleThreadExecutor()
    private val prefs get() = Wakes.prefs(host)

    private fun background(invoke: Invoke, action: () -> Unit) {
        worker.execute {
            try {
                action()
            } catch (e: Exception) {
                invoke.reject("push")
            }
        }
    }

    private fun permission(): String = when {
        Build.VERSION.SDK_INT < 33 ->
            if (host.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) "granted" else "denied"
        host.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED -> "granted"
        getPermissionState("notifications") == PermissionState.DENIED -> "denied"
        else -> "prompt"
    }

    @Command
    fun state(invoke: Invoke) = background(invoke) {
        val list = JSArray()
        for (id in UnifiedPush.getDistributors(host)) {
            val name = runCatching {
                val info = host.packageManager.getApplicationInfo(id, 0)
                host.packageManager.getApplicationLabel(info).toString()
            }.getOrDefault(id)
            list.put(JSObject().put("id", id).put("name", name))
        }
        val endpoint = prefs.getString("endpoint", null)
        invoke.resolve(
            JSObject()
                .put("available", true)
                .put("distributors", list)
                .put("picked", UnifiedPush.getAckDistributor(host))
                .put("registered", endpoint != null)
                .put("unsent", endpoint != null && endpoint != prefs.getString("sent", null))
                .put("failed", prefs.getString("failed", null))
                .put("permission", permission())
                .put("names", prefs.getString("news", null) != null && NewsKey.has(Wakes.NEWS_ALIAS))
        )
    }

    @Command
    fun permission(invoke: Invoke) {
        if (Build.VERSION.SDK_INT < 33 || permission() == "granted") {
            invoke.resolve(JSObject().put("permission", permission()))
        } else {
            requestPermissionForAlias("notifications", invoke, "answered")
        }
    }

    @PermissionCallback
    private fun answered(invoke: Invoke) {
        invoke.resolve(JSObject().put("permission", permission()))
    }

    @Command
    fun register(invoke: Invoke) = background(invoke) {
        val id = invoke.getArgs().getString("id")
        require(UnifiedPush.getDistributors(host).contains(id))
        synchronized(Wakes) { prefs.edit().remove("failed").putBoolean("wanted", true).commit() }
        UnifiedPush.saveDistributor(host, id)
        UnifiedPush.register(host)
        invoke.resolve()
    }

    @Command
    fun endpoint(invoke: Invoke) {
        invoke.resolve(
            JSObject().put("endpoint", prefs.getString("endpoint", null)).put("failed", prefs.getString("failed", null))
        )
    }

    @Command
    fun sent(invoke: Invoke) {
        prefs.edit().putString("sent", invoke.getArgs().getString("endpoint")).apply()
        invoke.resolve()
    }

    @Command
    fun unregister(invoke: Invoke) = background(invoke) {
        synchronized(Wakes) {
            Wakes.moved(prefs).remove("wanted").remove("endpoint").remove("sent").remove("failed").commit()
        }
        UnifiedPush.unregister(host)
        invoke.resolve()
    }

    @Command
    fun news(invoke: Invoke) {
        val blob = invoke.getArgs().getString("blob", null)
        synchronized(Wakes) {
            Wakes.moved(prefs).apply { if (blob == null) remove("news") else putString("news", blob) }.commit()
        }
        invoke.resolve()
    }

    @Command
    fun strings(invoke: Invoke) {
        prefs.edit().putString("strings", invoke.getArgs().getString("strings")).apply()
        invoke.resolve()
    }

    @Command
    fun seen(invoke: Invoke) {
        Wakes.seen(host, invoke.getArgs().getString("dir", null))
        invoke.resolve()
    }

    @Command
    fun forget(invoke: Invoke) = background(invoke) {
        // The page's words and the record's folder stay: they belong to no pairing. A
        // registration still waiting for its address goes too (`Wakes.endpoint` lets it go when
        // it comes), and so does a news answer on its way (the generation moved).
        val registered = synchronized(Wakes) {
            val had = Wakes.wanted(prefs)
            Wakes.moved(prefs).apply { Wakes.PAIRED.forEach { remove(it) } }.commit()
            host.getSystemService(NotificationManager::class.java).cancelAll()
            had
        }
        if (registered) runCatching { UnifiedPush.unregister(host) }
        invoke.resolve()
    }
}
