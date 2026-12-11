package com.qrscannerstudio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.LuminanceSource
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.io.File

/** Decodes QR codes with ZXing, from camera frames and from images. All methods return null when no code is found. */
internal object QRDecoder {
  private val hints = mapOf(
    DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
    DecodeHintType.TRY_HARDER to true,
  )

  private fun read(source: LuminanceSource): String? {
    for (candidate in arrayOf(source, source.invert())) { // the second one reads light-on-dark codes
      try {
        return QRCodeReader().decode(BinaryBitmap(HybridBinarizer(candidate)), hints).text
      } catch (_: Exception) {
      }
    }
    return null
  }

  /** `luma` is the Y plane of a camera frame; rows are `rowStride` bytes apart. */
  fun decodeFrame(luma: ByteArray, rowStride: Int, width: Int, height: Int): String? {
    val needed = rowStride * height
    val data = if (luma.size < needed) luma.copyOf(needed) else luma
    return read(PlanarYUVLuminanceSource(data, rowStride, height, 0, 0, width, height, false))
  }

  private fun decodeBitmap(bitmap: Bitmap): String? {
    val pixels = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    return read(RGBLuminanceSource(bitmap.width, bitmap.height, pixels))
  }

  /** Reads a `content://`, `file://` or plain path image. Large photos are scaled down; a few sizes are tried. */
  fun decodeUri(context: Context, uri: Uri): String? {
    val resolved = if (uri.scheme == null) Uri.fromFile(File(uri.toString())) else uri
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(resolved)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IllegalArgumentException("The image could not be read.")
    val longest = maxOf(bounds.outWidth, bounds.outHeight)
    for (target in intArrayOf(1600, 800, 2400)) {
      var sample = 1
      while (longest / (sample * 2) >= target) sample *= 2
      val options = BitmapFactory.Options().apply { inSampleSize = sample }
      val bitmap = context.contentResolver.openInputStream(resolved)?.use { BitmapFactory.decodeStream(it, null, options) } ?: continue
      try {
        decodeBitmap(bitmap)?.let { return it }
      } finally {
        bitmap.recycle()
      }
    }
    return null
  }
}
