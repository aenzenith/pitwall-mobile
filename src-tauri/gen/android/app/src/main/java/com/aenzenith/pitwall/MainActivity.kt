package com.aenzenith.pitwall

import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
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
