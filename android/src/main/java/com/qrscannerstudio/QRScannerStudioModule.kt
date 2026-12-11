package com.qrscannerstudio

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class QRScannerStudioModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private var pickPromise: Promise? = null

  private val listener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != REQUEST_PICK) return
      val promise = pickPromise ?: return
      pickPromise = null
      promise.resolve(if (resultCode == Activity.RESULT_OK) data?.data?.toString() else null)
    }
  }

  init {
    reactContext.addActivityEventListener(listener)
  }

  override fun getName() = "QRScannerStudio"

  /** Opens the system image picker (no storage permission needed). Resolves with an image URI, or null if cancelled. */
  @ReactMethod
  fun pickImage(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("SCANNER_UNAVAILABLE", "No foreground activity.")
      return
    }
    pickPromise?.resolve(null)
    pickPromise = promise
    try {
      val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
        type = "image/*"
        addCategory(Intent.CATEGORY_OPENABLE)
      }
      activity.startActivityForResult(Intent.createChooser(intent, null), REQUEST_PICK)
    } catch (e: Exception) {
      pickPromise = null
      promise.reject("SCANNER_UNAVAILABLE", e.message, e)
    }
  }

  /** Resolves with the QR text, or null when the image has no QR code. */
  @ReactMethod
  fun decodeImage(uri: String, promise: Promise) {
    Thread {
      try {
        promise.resolve(QRDecoder.decodeUri(reactContext, Uri.parse(uri)))
      } catch (e: Exception) {
        promise.reject("SCAN_INVALID_IMAGE", e.message, e)
      }
    }.start()
  }

  companion object {
    private const val REQUEST_PICK = 48211
  }
}
