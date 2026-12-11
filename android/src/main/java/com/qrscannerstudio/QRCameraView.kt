package com.qrscannerstudio

import android.view.View
import android.widget.FrameLayout
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

internal class CodeEvent(surfaceId: Int, viewId: Int, private val text: String) : Event<CodeEvent>(surfaceId, viewId) {
  override fun getEventName() = "topCode"
  override fun getEventData() = Arguments.createMap().apply { putString("data", text) }
}

/** Camera preview that reports every QR code it sees through the `onCode` event. */
internal class QRCameraView(private val reactContext: ThemedReactContext) : FrameLayout(reactContext) {
  var pendingActive = false
  var pendingFacing = "back"

  private val previewView = PreviewView(reactContext).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val executor: ExecutorService = Executors.newSingleThreadExecutor()
  private var provider: ProcessCameraProvider? = null
  private var boundFacing: String? = null
  private var isBound = false

  init {
    addView(previewView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  // React Native lays out only its own children, so lay out the native preview ourselves.
  private val relayout = Runnable {
    measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
    layout(left, top, right, bottom)
  }

  override fun requestLayout() {
    super.requestLayout()
    post(relayout)
  }

  fun applyProps() {
    if (!pendingActive) {
      unbind()
      return
    }
    if (isBound && boundFacing == pendingFacing) return
    bind()
  }

  private fun bind() {
    val owner = reactContext.currentActivity as? LifecycleOwner ?: return
    val facing = pendingFacing
    val future = ProcessCameraProvider.getInstance(reactContext)
    future.addListener({
      if (!pendingActive) return@addListener
      val cameraProvider = future.get()
      provider = cameraProvider
      cameraProvider.unbindAll()
      val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
      val analysis = ImageAnalysis.Builder()
        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
        .build()
        .also { it.setAnalyzer(executor, ::analyze) }
      val selector = if (facing == "front") CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
      try {
        cameraProvider.bindToLifecycle(owner, selector, preview, analysis)
        isBound = true
        boundFacing = facing
      } catch (_: Exception) {
        isBound = false
      }
    }, ContextCompat.getMainExecutor(reactContext))
  }

  private fun unbind() {
    provider?.unbindAll()
    isBound = false
    boundFacing = null
  }

  private fun analyze(image: ImageProxy) {
    try {
      val plane = image.planes[0]
      val buffer = plane.buffer
      val bytes = ByteArray(buffer.remaining())
      buffer.get(bytes)
      val text = QRDecoder.decodeFrame(bytes, plane.rowStride, image.width, image.height)
      if (text != null) post { emit(text) }
    } catch (_: Exception) {
    } finally {
      image.close()
    }
  }

  private fun emit(text: String) {
    val dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, id) ?: return
    dispatcher.dispatchEvent(CodeEvent(UIManagerHelper.getSurfaceId(this as View), id, text))
  }

  override fun onDetachedFromWindow() {
    unbind()
    super.onDetachedFromWindow()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (pendingActive) bind()
  }

  fun release() {
    unbind()
    executor.shutdown()
  }
}
