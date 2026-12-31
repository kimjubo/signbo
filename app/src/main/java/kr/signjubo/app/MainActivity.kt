package kr.signjubo.app

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.util.Base64
import android.util.Log
import android.webkit.*
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.exifinterface.media.ExifInterface
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.concurrent.thread
import kotlin.math.max

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private val inbox by lazy { File(filesDir, "in").apply { mkdirs() } }

    private val camera = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val d = r.data ?: return@registerForActivityResult
        val path = d.getStringExtra("path") ?: return@registerForActivityResult
        background { sendPhoto(File(path), d.getDoubleArrayExtra("up"), d.getDoubleExtra("fRatio", 0.0)) }
    }
    private val gallery = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) background { sendPhoto(copyIn(u, "pick"), null, 0.0) } }
    private val logo = registerForActivityResult(ActivityResultContracts.OpenDocument()) { u -> if (u != null) background { sendLogo(u) } }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        enableEdgeToEdge()
        inbox.listFiles()?.forEach { it.delete() }
        File(cacheDir, "share").listFiles()?.forEach { it.delete() }
        val root = FrameLayout(this).apply { setBackgroundColor(Color.WHITE) }
        web = WebView(this); root.addView(web); setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, i ->
            val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom); WindowInsetsCompat.CONSUMED
        }
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/in/", WebViewAssetLoader.InternalStoragePathHandler(this, inbox))
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false; setSupportZoom(false); textZoom = 100 }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = loader.shouldInterceptRequest(r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = r.url.host != HOST
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { recreate(); return true }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(m: ConsoleMessage): Boolean { Log.println(if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.ERROR else Log.INFO, "SignJubo", "${m.message()} (${m.sourceId()}:${m.lineNumber()})"); return true }
        }
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0)
        web.addJavascriptInterface(Bridge(), "Native")
        web.loadUrl("https://$HOST/index.html")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = web.evaluateJavascript("window.onNative?.back()") { if (it != "true") moveTaskToBack(true) }
        })
    }

    inner class Bridge {
        @JavascriptInterface fun takePhoto() = runOnUiThread { camera.launch(Intent(this@MainActivity, CameraActivity::class.java)) }
        @JavascriptInterface fun pickPhoto() = runOnUiThread { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        @JavascriptInterface fun pickLogo() = runOnUiThread { logo.launch(arrayOf("image/*", "application/pdf", "application/postscript", "application/illustrator", "application/octet-stream")) }
        @JavascriptInterface fun ready() {}
        @JavascriptInterface fun setLang(l: String) = Words.set(this@MainActivity, l)
        /** 폰에 저장: 저장할 곳을 고르는 창을 바로 연다 */
        @JavascriptInterface fun save(name: String, mime: String, data: String) = background {
            val f = put(name, data)
            runOnUiThread { startActivity(Intent(this@MainActivity, SaveActivity::class.java).putExtra("path", f.path).putExtra("mime", mime)) }
        }
        /** 메일 앱만 골라 파일을 첨부한 새 메일을 연다. 보내는 건 사용자가 한다 */
        @JavascriptInterface fun mail(files: String, subject: String, body: String) = background {
            val list = JSONArray(files); val uris = ArrayList<Uri>()
            for (i in 0 until list.length()) uris += FileProvider.getUriForFile(this@MainActivity, "$packageName.files", list.getJSONArray(i).let { put(it.getString(0), it.getString(1)) })
            val send = Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris).putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, body).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            send.clipData = android.content.ClipData.newRawUri(subject, uris[0]).apply { uris.drop(1).forEach { addItem(android.content.ClipData.Item(it)) } }
            // mailto 를 받는 앱 = 메일 앱. selector 방식은 최신 안드로이드가 막아서 직접 고른다
            @Suppress("DEPRECATION") val mailers = packageManager.queryIntentActivities(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")), 0).map { it.activityInfo.packageName }.toSet()
            val (ok, rest) = packageManager.queryIntentActivities(send, 0).map { it.activityInfo }.partition { it.packageName in mailers }
            val one = ok.map { it.packageName }.distinct().singleOrNull()
            runOnUiThread { when {
                ok.isEmpty() -> call("message", JSONObject.quote(Words.of(this@MainActivity, "No email app on this phone. Download the files instead.", "폰에 메일 앱이 없어요. 파일 받기를 써 주세요.")))
                one != null -> startActivity(send.setPackage(one))
                else -> startActivity(Intent.createChooser(send, subject).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, rest.map { android.content.ComponentName(it.packageName, it.name) }.toTypedArray()))
            } }
        }
        private fun put(name: String, data: String) = File(File(cacheDir, "share").apply { mkdirs() }, name.replace(Regex("[\\\\/:*?\"<>|]"), "_")).apply { writeBytes(Base64.decode(data, Base64.DEFAULT)) }
        @JavascriptInterface fun share(name: String, mime: String, data: String, title: String) = background {
            val f = put(name, data)
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
            val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_SUBJECT, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            send.clipData = android.content.ClipData.newRawUri(name, uri)
            val save = Intent(this@MainActivity, SaveActivity::class.java).putExtra("path", f.path).putExtra("mime", mime)
            runOnUiThread { startActivity(Intent.createChooser(send, title).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(save))) }
        }
    }

    private fun background(f: () -> Unit) { thread { try { f() } catch (e: Throwable) { Log.e("SignJubo", "작업 실패", e); call("message", JSONObject.quote(Words.of(this, "This file won't open. Try another one.", "파일을 열지 못했어요. 다른 파일로 해보세요."))) } } }
    private fun call(fn: String, arg: String) = runOnUiThread { web.evaluateJavascript("window.onNative.$fn($arg)", null) }

    private fun displayName(u: Uri) = contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "logo"
    private fun copyIn(u: Uri, tag: String): File {
        val f = File(inbox, "$tag${System.nanoTime()}")
        contentResolver.openInputStream(u)!!.use { i -> f.outputStream().use { o ->
            val buf = ByteArray(65536); var total = 0L
            while (true) { val n = i.read(buf); if (n < 0) break; total += n; require(total < 60_000_000) { "too large" }; o.write(buf, 0, n) }
        } }
        return f
    }

    /** 방향을 바로 세우고 줄여서 화면으로 넘긴다. fRatio = 초점거리(px) / 긴 변(px) */
    private fun sendPhoto(src: File, up: DoubleArray?, fRatio: Double) {
        val ex = ExifInterface(src)
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; BitmapFactory.decodeFile(src.path, o)
        o.inJustDecodeBounds = false; o.inSampleSize = 1; while (max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= MAX) o.inSampleSize *= 2
        var b = BitmapFactory.decodeFile(src.path, o) ?: error("decode")
        val m = Matrix(); val k = MAX.toFloat() / max(b.width, b.height); if (k < 1) m.postScale(k, k)
        val deg = ex.rotationDegrees; if (ex.isFlipped) m.postScale(-1f, 1f); m.postRotate(deg.toFloat())
        b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true)
        val out = File(inbox, "photo${System.nanoTime()}.jpg"); out.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        src.delete()
        var f = fRatio
        if (f <= 0) { val f35 = ex.getAttributeInt(ExifInterface.TAG_FOCAL_LENGTH_IN_35MM_FILM, 0); if (f35 in 10..300) f = f35 / 36.0 }
        val j = JSONObject().put("url", "/in/${out.name}").put("w", b.width)
        if (f > 0) j.put("f", f * max(b.width, b.height)); if (up != null) j.put("up", JSONArray(up.toList()))
        call("photo", j.toString())
    }

    private fun sendLogo(u: Uri) {
        val name = displayName(u); val f = copyIn(u, "logo"); val head = f.inputStream().use { s -> ByteArray(1024).let { String(it, 0, max(0, s.read(it)), Charsets.ISO_8859_1) } }
        val mime = when {
            head.contains("%PDF-") -> { // PDF 와 PDF 호환 AI
                PdfRenderer(ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)).use { r -> r.openPage(0).use { p ->
                    val k = 1600f / max(p.width, p.height); val b = Bitmap.createBitmap((p.width * k).toInt().coerceAtLeast(1), (p.height * k).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
                    p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT); f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
                } }; "image/png"
            }
            head.contains("<svg", true) || name.endsWith(".svg", true) -> "image/svg+xml"
            head.startsWith("\u0089PNG") -> "image/png"
            head.startsWith("\u00ff\u00d8") -> "image/jpeg"
            else -> { val b = BitmapFactory.decodeFile(f.path) ?: run { call("message", JSONObject.quote(Words.of(this, "Use an SVG, PNG, JPG, WEBP, PDF or AI file.", "SVG, PNG, JPG, WEBP, PDF, AI 파일을 골라 주세요."))); return }; f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }; "image/png" }
        }
        call("logo", JSONObject().put("url", "/in/${f.name}").put("name", name).put("mime", mime).toString())
    }

    companion object { const val HOST = "appassets.androidplatform.net"; const val MAX = 2048 }
}
