package com.aenzenith.pitwall

/** The news line's client in the app's Rust library (`news.rs`). */
object NewsLine {
    init {
        System.loadLibrary("pitwall_mobile_lib")
    }

    /** `{notices: [{project, event, at}], now}` as JSON, or null: the Mac out of reach or silent. */
    @JvmStatic
    external fun recent(dir: String, key: ByteArray, since: Long): String?
}
