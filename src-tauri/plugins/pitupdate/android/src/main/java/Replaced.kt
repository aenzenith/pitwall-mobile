package com.aenzenith.pitupdate

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat

/**
 * The notice after an update the app installed itself: Android ends the old version's process as
 * it installs, so the new one, which Android tells it replaced the app (`MY_PACKAGE_REPLACED`),
 * says it is in, once, with the words the old one wrote down as it handed the file over. Only an
 * update the app asked for is told of (its version code written down before the commit and the
 * same as the one now installed); one installed from a browser or a file manager says nothing,
 * since that installer shows its own Open. Nothing of the user's is in it: the version alone.
 */
class Replaced : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val prefs = prefs(context)
        val code = prefs.getLong(CODE, -1L)
        val title = prefs.getString(TITLE, null)
        val body = prefs.getString(BODY, null)
        val channel = prefs.getString(CHANNEL, null)
        forget(context)
        if (code < 0 || title.isNullOrBlank() || body.isNullOrBlank()) return
        val now = runCatching { context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode }.getOrNull()
        if (now != code) return
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, channel?.ifBlank { null } ?: "Pitwall", NotificationManager.IMPORTANCE_DEFAULT),
        )
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } ?: return
        val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        // The app's own small notice icon, the one its wakes use; its launcher icon where it has none.
        val icon = context.resources.getIdentifier("ic_notice", "drawable", context.packageName).takeIf { it != 0 }
            ?: context.applicationInfo.icon
        val notice = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(icon)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()
        runCatching { manager.notify(NOTICE_ID, notice) }
    }

    companion object {
        private const val PREFS = "pitwall-update"
        private const val CODE = "code"
        private const val TITLE = "title"
        private const val BODY = "body"
        private const val CHANNEL = "channel"
        private const val CHANNEL_ID = "pitwall-updates"
        private const val NOTICE_ID = 7101

        private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        /** Written as the install is handed to Android: which version is coming, and its notice. */
        fun expect(context: Context, code: Long, title: String, body: String, channel: String) {
            prefs(context).edit()
                .putLong(CODE, code)
                .putString(TITLE, title.take(120))
                .putString(BODY, body.take(240))
                .putString(CHANNEL, channel.take(60))
                .commit()
        }

        /** An install that didn't go through tells nothing later. */
        fun forget(context: Context) {
            prefs(context).edit().clear().commit()
        }

        /**
         * As the app starts: a notice expected for another version than the one running is left
         * from an install whose end was never heard (its process ended first), and is forgotten.
         * One for this very version stays: Android is about to tell this app it was replaced.
         */
        fun settle(context: Context, installed: Long) {
            val prefs = prefs(context)
            if (prefs.contains(CODE) && prefs.getLong(CODE, -1) != installed) forget(context)
        }
    }
}
