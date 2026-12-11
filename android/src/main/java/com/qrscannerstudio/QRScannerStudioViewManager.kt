package com.qrscannerstudio

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class QRScannerStudioViewManager : SimpleViewManager<QRCameraView>() {
  override fun getName() = "QRScannerStudioView"

  override fun createViewInstance(context: ThemedReactContext) = QRCameraView(context)

  @ReactProp(name = "active")
  fun setActive(view: QRCameraView, active: Boolean) {
    view.pendingActive = active
  }

  @ReactProp(name = "facing")
  fun setFacing(view: QRCameraView, facing: String?) {
    view.pendingFacing = facing ?: "back"
  }

  override fun onAfterUpdateViewProperties(view: QRCameraView) {
    view.applyProps()
  }

  override fun onDropViewInstance(view: QRCameraView) {
    view.release()
    super.onDropViewInstance(view)
  }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    mapOf("topCode" to mapOf("registrationName" to "onCode"))
}
