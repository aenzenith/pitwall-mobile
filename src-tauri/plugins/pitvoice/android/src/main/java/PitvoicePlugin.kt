package com.aenzenith.pitvoice

import android.Manifest
import android.app.Activity
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Base64
import androidx.appcompat.app.AppCompatActivity
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import kotlin.math.sqrt

@InvokeArg
class StartArgs {
    lateinit var onFrame: Channel
}

/**
 * The microphone for voice typing. `start` opens it (once the app holds RECORD_AUDIO) and sends the
 * page each 96 ms of sound as `{pcm, level}` (16-bit little-endian mono at 16 kHz, base64; its RMS
 * from 0 to 1), then `{end}` once it closed: `stopped` (the page's `stop`), `paused` (the app left
 * the screen), `limit` (past the longest take) or `failed`. Nothing of the sound is kept here: each
 * frame goes to the page and is dropped.
 */
@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")])
class PitvoicePlugin(private val activity: Activity) : Plugin(activity) {
    private class Take(val record: AudioRecord, val channel: Channel) {
        @Volatile var running = true
        @Volatile var why = "stopped"
        var thread: Thread? = null
    }

    private val lock = Any()
    private var take: Take? = null
    // Out of sight (the activity stopped: another app, home, the screen off). A permission sheet
    // only pauses the activity, so the first take still starts once it is answered; a start that
    // comes once the app has left never opens the microphone.
    private var stopped = false

    @Command
    fun start(invoke: Invoke) {
        val args = invoke.parseArgs(StartArgs::class.java)
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            invoke.reject("denied")
            return
        }
        if (synchronized(lock) { stopped }) {
            invoke.reject("paused")
            return
        }
        // One take at a time: one under way before ends first.
        stopTake("stopped")
        val least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (least <= 0) {
            invoke.reject("failed")
            return
        }
        val record = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(least, FRAME * 2 * 4))
        } catch (e: Exception) {
            invoke.reject("failed")
            return
        }
        if (record.state != AudioRecord.STATE_INITIALIZED) {
            record.release()
            invoke.reject("failed")
            return
        }
        try {
            record.startRecording()
        } catch (e: Exception) {
            record.release()
            invoke.reject("failed")
            return
        }
        if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
            // Another app holds the microphone.
            record.release()
            invoke.reject("busy")
            return
        }
        val next = Take(record, args.onFrame)
        // The app may have left while the microphone opened: under the lock either the stop sees
        // this take and ends it, or this start sees the stop and lets the microphone go.
        val gone = synchronized(lock) {
            if (!stopped) take = next
            stopped
        }
        if (gone) {
            try {
                record.stop()
            } catch (e: Exception) {
            }
            record.release()
            invoke.reject("paused")
            return
        }
        next.thread = Thread({ listen(next) }, "pitvoice").also { it.start() }
        invoke.resolve()
    }

    @Command
    fun stop(invoke: Invoke) {
        stopTake("stopped")
        invoke.resolve()
    }

    override fun onPause(activity: AppCompatActivity) {
        stopTake("paused")
    }

    override fun onStop(activity: AppCompatActivity) {
        synchronized(lock) { stopped = true }
        stopTake("paused")
    }

    override fun onRestart(activity: AppCompatActivity) {
        synchronized(lock) { stopped = false }
    }

    override fun onResume(activity: AppCompatActivity) {
        synchronized(lock) { stopped = false }
    }

    override fun onDestroy(activity: AppCompatActivity) {
        stopTake("paused")
    }

    /** Ends the take under way, if any; its thread lets the microphone go and tells the page. */
    private fun stopTake(why: String) {
        val ending = synchronized(lock) {
            val was = take
            take = null
            was
        } ?: return
        ending.why = why
        ending.running = false
        try {
            ending.record.stop()
        } catch (e: Exception) {
        }
        ending.thread?.join(500)
    }

    private fun listen(take: Take) {
        val samples = ShortArray(FRAME)
        val started = System.nanoTime()
        var failed = false
        while (take.running) {
            var filled = 0
            while (filled < FRAME && take.running) {
                val read = take.record.read(samples, filled, FRAME - filled)
                if (read < 0) {
                    failed = true
                    break
                }
                filled += read
            }
            if (failed) break
            if (filled > 0 && !send(take, samples, filled)) {
                failed = true
                break
            }
            // The Mac holds two minutes at most; this side never records much past them.
            if (System.nanoTime() - started > LONGEST_NS) {
                take.why = "limit"
                break
            }
        }
        take.running = false
        synchronized(lock) {
            if (this.take === take) this.take = null
        }
        try {
            take.record.stop()
        } catch (e: Exception) {
        }
        take.record.release()
        val end = JSObject()
        end.put("end", if (failed) "failed" else take.why)
        try {
            take.channel.send(end)
        } catch (e: Exception) {
        }
    }

    /** One frame to the page; false once the page can't take it (the take then ends). */
    private fun send(take: Take, samples: ShortArray, count: Int): Boolean {
        val bytes = ByteArray(count * 2)
        var sum = 0.0
        for (i in 0 until count) {
            val sample = samples[i].toInt()
            bytes[i * 2] = (sample and 0xff).toByte()
            bytes[i * 2 + 1] = ((sample shr 8) and 0xff).toByte()
            val unit = sample / 32768.0
            sum += unit * unit
        }
        val frame = JSObject()
        frame.put("pcm", Base64.encodeToString(bytes, Base64.NO_WRAP))
        frame.put("level", sqrt(sum / count))
        return try {
            take.channel.send(frame)
            true
        } catch (e: Exception) {
            false
        }
    }

    companion object {
        private const val RATE = 16000
        /** 96 ms of sound. */
        private const val FRAME = 1536
        private const val LONGEST_NS = 125_000_000_000L
    }
}
