package com.aenzenith.pitwall

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.icu.text.PluralRules
import android.os.PowerManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.aenzenith.pitkeys.NewsKey
import org.json.JSONArray
import org.unifiedpush.android.connector.UnifiedPush
import org.json.JSONObject
import java.util.Locale

/**
 * The wakes the Mac sends, counted and told. A wake says only that something happened: the
 * notification says how many since the app was last on the screen, and, while a news key is kept
 * (names on the lock screen, on here and on the Mac), the projects and events the Mac names on the
 * news line. Kept here, readable by this app alone: the push address, the address the Mac was
 * given, the count, the news key wrapped, the folder of the pairing's record and the words.
 */
object Wakes {
    const val NEWS_ALIAS = "pitwall-news"
    private const val CHANNEL = "pitwall-wakes"
    private const val ID = 1
    private const val LINES = 5
    // The news line's own deadline is 8 s (`news.rs`): the CPU is held a little longer.
    private const val HOLD_MS = 10_000L

    /** What belongs to the pairing, gone with it. */
    val PAIRED = listOf("endpoint", "sent", "failed", "news", "count", "seen", "skew", "wanted")

    fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences("pitwall-push", Context.MODE_PRIVATE)

    /** Whether a registration is wanted: set as the user turns wakes on, gone with them or the
     *  pairing. A registration made before the flag existed counts by its address. */
    fun wanted(prefs: SharedPreferences): Boolean = prefs.getBoolean("wanted", prefs.contains("endpoint"))

    /** The push service's address. One that comes for a registration no longer wanted (the
     *  pairing or its notices went while it was on its way) is let go, never kept. */
    fun endpoint(context: Context, url: String?) {
        synchronized(this) {
            val prefs = prefs(context)
            if (url != null && !wanted(prefs)) {
                runCatching { UnifiedPush.unregister(context) }
                return
            }
            prefs.edit().apply {
                if (url == null) remove("endpoint") else putString("endpoint", url)
                remove("failed")
            }.commit()
        }
    }

    /** Anything that changes whose news a wake may name (the app seen, the pairing or its news
     *  key changed): a news answer begun before it names nothing. */
    fun moved(prefs: SharedPreferences): SharedPreferences.Editor =
        prefs.edit().putLong("generation", prefs.getLong("generation", 0) + 1)

    fun failed(context: Context, reason: String) {
        prefs(context).edit().putString("failed", reason).apply()
    }

    /** The app is on the screen: what the Mac says shows there, and nothing is counted. */
    private fun visible(): Boolean =
        ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)

    fun wake(context: Context) {
        val prefs = prefs(context)
        // A wake of a registration no longer wanted tells nothing.
        if (!wanted(prefs)) return
        if (visible()) {
            // Seen as it happened: a later wake names only what comes after.
            prefs.edit().putLong("seen", System.currentTimeMillis()).apply()
            return
        }
        val count = prefs.getInt("count", 0) + 1
        prefs.edit().putInt("count", count).apply()
        post(context, count, null)
        val blob = prefs.getString("news", null) ?: return
        val dir = prefs.getString("dir", null) ?: return
        val generation = prefs.getLong("generation", 0)
        val app = context.applicationContext
        // The count shows at once; the names replace it once the Mac answered, within the news
        // line's own deadline. The connector lets its wake lock go as this returns: the thread
        // holds its own.
        val lock = app.getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pitwall:news")
            .apply { acquire(HOLD_MS) }
        Thread {
            try {
                ask(app, prefs, blob, dir, count, generation)
            } finally {
                if (lock.isHeld) lock.release()
            }
        }.start()
    }

    private fun ask(app: Context, prefs: SharedPreferences, blob: String, dir: String, count: Int, generation: Long) {
        // What came after the app was last on the screen, on the Mac's clock (the latest skew).
        val seen = prefs.getLong("seen", 0)
        val since = if (seen == 0L) 0L else seen + prefs.getLong("skew", 0)
        val key = NewsKey.unwrap(NEWS_ALIAS, blob) ?: return
        val answer = try {
            NewsLine.recent(dir, key, since)
        } catch (_: Throwable) {
            null
        } finally {
            key.fill(0)
        }
        val data = answer?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return
        prefs.edit().putLong("skew", data.optLong("now") - System.currentTimeMillis()).apply()
        val notices = data.optJSONArray("notices") ?: return
        if (notices.length() == 0) return
        // Weighed again right before the names show: a newer wake tells it again, and an app
        // opened meanwhile, a pairing gone or names turned off since want none.
        synchronized(this) {
            if (prefs.getInt("count", 0) != count || prefs.getLong("generation", 0) != generation) return
            if (prefs.getString("news", null) != blob || !wanted(prefs) || visible()) return
            post(app, count, notices)
        }
    }

    /** The app came to the screen: the count starts again and only what comes after shows. */
    fun seen(context: Context, dir: String?) {
        synchronized(this) {
            val prefs = prefs(context)
            moved(prefs).apply {
                putInt("count", 0)
                putLong("seen", System.currentTimeMillis())
                if (dir != null) putString("dir", dir)
            }.commit()
            context.getSystemService(NotificationManager::class.java).cancel(ID)
        }
    }

    private fun words(context: Context): JSONObject =
        runCatching { JSONObject(prefs(context).getString("strings", null) ?: "{}") }.getOrDefault(JSONObject())

    /** A count's title in the page's language, its plural form picked by the language's rules:
     *  `count` for the events the Mac named, `wakes` for the wakes alone (one may stand for several
     *  events the Mac sent together). */
    private fun title(words: JSONObject, n: Int, key: String = "count"): String {
        val forms = words.optJSONObject(key) ?: words.optJSONObject("count") ?: return "Pitwall · $n"
        val lang = words.optString("lang", "en")
        val form = runCatching { PluralRules.forLocale(Locale.forLanguageTag(lang)).select(n.toDouble()) }.getOrDefault("other")
        val text = forms.optString(form).ifEmpty { forms.optString("other") }.ifEmpty { "Pitwall · {n}" }
        return text.replace("{n}", n.toString())
    }

    private fun post(context: Context, count: Int, notices: JSONArray?) {
        val words = words(context)
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, words.optString("channel").ifEmpty { "Pitwall" }, NotificationManager.IMPORTANCE_HIGH)
        )
        val open = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val events = words.optJSONObject("events") ?: JSONObject()
        val builder = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setContentIntent(open)
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_EVENT)
            // The words name nothing but what the user let the lock screen show.
            .setVisibility(Notification.VISIBILITY_PUBLIC)
        val said = notices?.let { list -> (0 until list.length()).mapNotNull { list.optJSONObject(it) } }.orEmpty()
        fun event(notice: JSONObject) = events.optString(notice.optString("event")).ifEmpty { words.optString("open") }
        fun project(notice: JSONObject) = if (notice.isNull("project")) "Pitwall" else notice.optString("project", "Pitwall")
        when {
            said.size == 1 -> builder.setContentTitle(project(said[0])).setContentText(event(said[0]))
            said.size > 1 -> {
                val style = Notification.InboxStyle()
                said.takeLast(LINES).reversed().forEach { style.addLine("${project(it)} · ${event(it)}") }
                builder.setContentTitle(title(words, said.size))
                    .setContentText("${project(said.last())} · ${event(said.last())}")
                    .setStyle(style)
            }
            else -> builder.setContentTitle(title(words, count, "wakes")).setContentText(words.optString("open"))
        }
        manager.notify(ID, builder.build())
    }
}
