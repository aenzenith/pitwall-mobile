package com.aenzenith.pitcanvas

import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Semaphore
import org.json.JSONObject

/** One piece of a file the Mac read, and which file it is of. */
internal class Piece(val size: Long, val kind: String, val stamp: Long, val bytes: ByteArray)

/**
 * A canvas's bytes, asked of the Mac over the app's own line (the app's Rust library,
 * `src-tauri/src/canvas.rs`), a piece at a time. A few at once: what waits for a phone at the Mac's
 * end is bounded.
 */
internal object Pages {
    private val line = Semaphore(4)

    @JvmStatic private external fun read(page: String, path: String, from: Long): ByteArray?

    fun piece(page: String, path: String, from: Long): Piece? {
        line.acquire()
        val answer = try {
            read(page, path, from)
        } catch (e: UnsatisfiedLinkError) {
            null
        } finally {
            line.release()
        } ?: return null
        // `{"size":…,"kind":…,"stamp":…}`, a new line, the bytes.
        val end = answer.indexOf('\n'.code.toByte())
        if (end < 0) return null
        val head = JSONObject(String(answer, 0, end, Charsets.UTF_8))
        return Piece(head.getLong("size"), head.getString("kind"), head.getLong("stamp"), answer.copyOfRange(end + 1, answer.size))
    }
}

/** The file whose first piece is `first`, the rest asked for as it is read. */
internal class PieceStream(private val page: String, private val path: String, first: Piece) : InputStream() {
    private val size = first.size
    private val stamp = first.stamp
    private var held = ByteArrayInputStream(first.bytes)
    private var from = first.bytes.size.toLong()
    @Volatile private var closed = false

    /** False at the file's end. */
    private fun more(): Boolean {
        if (held.available() > 0) return true
        if (from >= size) return false
        if (closed) throw IOException("closed")
        val next = Pages.piece(page, path, from) ?: throw IOException("gone")
        // Written over meanwhile: never half of one file and half of another.
        if (next.size != size || next.stamp != stamp || next.bytes.isEmpty()) throw IOException("changed")
        from += next.bytes.size
        held = ByteArrayInputStream(next.bytes)
        return true
    }

    override fun read(): Int = if (more()) held.read() else -1

    override fun read(into: ByteArray, off: Int, len: Int): Int = if (len == 0) 0 else if (more()) held.read(into, off, len) else -1

    override fun available(): Int = held.available()

    override fun close() {
        closed = true
    }
}
