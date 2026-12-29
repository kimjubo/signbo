package kr.signjubo.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.*
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.os.Bundle
import android.view.*
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.*
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import kotlin.math.*

/** 셔터 순간의 중력 방향과 렌즈 초점거리를 사진과 함께 기록한다. 이 둘이 있어야 사진에서 치수를 잴 수 있다. */
class CameraActivity : ComponentActivity(), SensorEventListener {
    private lateinit var preview: PreviewView
    private lateinit var level: LevelView
    private lateinit var shutter: Button
    private var capture: ImageCapture? = null
    private var fRatio = 0.0
    private val g = FloatArray(3)
    private var hasG = false
    private var rot = Surface.ROTATION_0
    private val sensors by lazy { getSystemService(SENSOR_SERVICE) as SensorManager }
    private val ask = registerForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) start() else { Toast.makeText(this, Words.of(this, "Allow the camera to take a photo, or choose one you already have.", "카메라를 허용해야 찍을 수 있어요. 사진 고르기도 돼요."), Toast.LENGTH_LONG).show(); finish() } }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state); enableEdgeToEdge(androidx.activity.SystemBarStyle.dark(Color.TRANSPARENT), androidx.activity.SystemBarStyle.dark(Color.TRANSPARENT))
        val d = resources.displayMetrics.density; fun dp(v: Int) = (v * d).roundToInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.rgb(22, 25, 27)) }
        val hint = TextView(this).apply { text = Words.of(context, "Include the line where the wall meets the ground", "벽과 땅이 만나는 선까지 나오게 찍어 주세요"); setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER; setPadding(dp(16), dp(14), dp(16), dp(14)) }
        val box = FrameLayout(this); preview = PreviewView(this).apply { scaleType = PreviewView.ScaleType.FIT_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE }; level = LevelView(this)
        box.addView(preview); box.addView(level)
        val bar = FrameLayout(this).apply { setPadding(dp(16), dp(16), dp(16), dp(20)) }
        shutter = Button(this).apply { contentDescription = Words.of(context, "Take photo", "사진 찍기"); background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(Color.rgb(255, 200, 0)); setStroke(dp(4), Color.WHITE) }; isEnabled = false; setOnClickListener { shoot() } }
        val close = Button(this, null, android.R.attr.borderlessButtonStyle).apply { text = Words.of(context, "Close", "닫기"); setTextColor(Color.WHITE); textSize = 16f; setOnClickListener { finish() } }
        bar.addView(shutter, FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER)); bar.addView(close, FrameLayout.LayoutParams(-2, dp(48), Gravity.START or Gravity.CENTER_VERTICAL))
        root.addView(hint); root.addView(box, LinearLayout.LayoutParams(-1, 0, 1f)); root.addView(bar); setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, i -> val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); v.setPadding(b.left, b.top, b.right, b.bottom); i }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) start() else ask.launch(Manifest.permission.CAMERA)
    }
    override fun onResume() { super.onResume(); (sensors.getDefaultSensor(Sensor.TYPE_GRAVITY) ?: sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER))?.let { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) } }
    override fun onPause() { super.onPause(); sensors.unregisterListener(this) }
    override fun onAccuracyChanged(s: Sensor?, a: Int) {}
    override fun onSensorChanged(e: SensorEvent) {
        for (i in 0..2) g[i] = if (hasG) g[i] * .7f + e.values[i] * .3f else e.values[i]; hasG = true
        val deg = Math.toDegrees(atan2(g[0].toDouble(), g[1].toDouble())) // 0 = 세로, 90 = 왼쪽으로 눕힘
        if (hypot(g[0], g[1]) > 4) rot = when { abs(deg) < 40 -> Surface.ROTATION_0; deg in 50.0..130.0 -> Surface.ROTATION_90; deg in -130.0..-50.0 -> Surface.ROTATION_270; abs(deg) > 140 -> Surface.ROTATION_180; else -> rot }
        level.up = floatArrayOf(g[0], g[1], g[2]); level.invalidate()
    }

    @OptIn(ExperimentalCamera2Interop::class)
    private fun start() {
        val fut = ProcessCameraProvider.getInstance(this)
        fut.addListener({
            try {
                val p = fut.get(); val sel = ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()
                val pv = Preview.Builder().setResolutionSelector(sel).build().also { it.surfaceProvider = preview.surfaceProvider }
                val cap = ImageCapture.Builder().setResolutionSelector(sel).setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).build()
                p.unbindAll(); val cam = p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, pv, cap)
                val c = Camera2CameraInfo.from(cam.cameraInfo)
                val f = c.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
                val size = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE); val act = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE); val px = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
                if (f != null && size != null && size.width > 0) { val used = size.width * (if (act != null && px != null && px.width > 0) act.width().toDouble() / px.width else 1.0); (f / used).let { if (it in 0.3..4.0) fRatio = it } }
                level.fRatio = if (fRatio > 0) fRatio else .78
                capture = cap; shutter.isEnabled = true
            } catch (e: Exception) { android.util.Log.e("SignJubo", "camera", e); Toast.makeText(this, Words.of(this, "The camera didn't open.", "카메라를 열지 못했어요."), Toast.LENGTH_LONG).show(); finish() }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun shoot() {
        val cap = capture ?: return; shutter.isEnabled = false
        cap.targetRotation = rot; val v = g.copyOf(); val r = rot; val ok = hasG
        val f = File(cacheDir, "shot${System.nanoTime()}.jpg")
        cap.takePicture(ImageCapture.OutputFileOptions.Builder(f).build(), ContextCompat.getMainExecutor(this), object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(o: ImageCapture.OutputFileResults) {
                val i = Intent().putExtra("path", f.path).putExtra("fRatio", fRatio); if (ok) i.putExtra("up", toImage(v, r))
                setResult(Activity.RESULT_OK, i); finish()
            }
            override fun onError(e: ImageCaptureException) { shutter.isEnabled = true; Toast.makeText(this@CameraActivity, Words.of(this@CameraActivity, "That didn't work. Tap again.", "찍지 못했어요. 다시 눌러 주세요."), Toast.LENGTH_SHORT).show() }
        })
    }

    companion object {
        /** 기기 좌표의 '위' → 바로 세운 사진의 카메라 좌표 (x 오른쪽, y 아래, z 앞) */
        fun toImage(g: FloatArray, rotation: Int): DoubleArray {
            val x = g[0].toDouble(); val y = g[1].toDouble(); val z = g[2].toDouble()
            // 사진의 오른쪽·위 축을 기기 좌표로 나타낸 것
            val (rx, ry) = when (rotation) { Surface.ROTATION_90 -> -y to x; Surface.ROTATION_270 -> y to -x; Surface.ROTATION_180 -> -x to -y; else -> x to y }
            val n = sqrt(x * x + y * y + z * z).coerceAtLeast(1e-6)
            return doubleArrayOf(rx / n, -ry / n, -z / n)
        }
    }

    /** 눈높이(수평선) 안내 */
    @SuppressLint("ViewConstructor")
    class LevelView(c: Activity) : View(c) {
        var up: FloatArray? = null; var fRatio = .78
        private val d = resources.displayMetrics.density
        private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = 2.5f * d; textSize = 13 * d; typeface = Typeface.DEFAULT_BOLD }
        override fun onDraw(c: Canvas) {
            val u = up ?: return; val w = min(width.toFloat(), height * .75f); val h = w / .75f; val f = (h * fRatio).toFloat(); val nz = -u[2]
            // 수평선 위의 점: ux*x + uy*y + nz*f = 0 (y 위쪽)
            val l = hypot(u[0], u[1]); if (l < 2) return; val dist = -nz * f / l
            c.save(); c.clipRect((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2); c.translate(width / 2f, height / 2f); c.rotate(Math.toDegrees(atan2(u[0].toDouble(), u[1].toDouble())).toFloat())
            p.color = Color.rgb(255, 200, 0); c.drawLine(-w, -dist, w, -dist, p); val t = Words.of(context, "Camera height", "카메라 높이"); val tw = p.measureText(t); c.drawRect(-tw / 2 - 8 * d, -dist - 11 * d, tw / 2 + 8 * d, -dist + 11 * d, p); p.color = Color.rgb(22, 25, 27); c.drawText(t, -tw / 2, -dist + 4.5f * d, p); c.restore()
        }
    }
}
