package com.aenzenith.pitwall

import android.os.Build
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Screenshots are allowed, so that a bug can be shown. The recents screen still gets no picture
    // of the app (Android 13 on), as Pitwall locks once it is out of sight.
    if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  // Pitwall locks once it is out of sight (Settings › On return from the background). onStop,
  // not onPause: a permission dialog or the system's biometric sheet pauses the activity
  // without hiding it.
  override fun onStop() {
    super.onStop()
    appHidden()
  }

  private external fun appHidden()
}
