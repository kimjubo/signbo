package kr.signjubo.app

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import java.io.File

/** 공유 창의 '폰에 저장' */
class SaveActivity : ComponentActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val f = File(intent.getStringExtra("path") ?: return finish())
        if (f.canonicalFile.parentFile != File(cacheDir, "share").canonicalFile) return finish()
        val pick = registerForActivityResult(ActivityResultContracts.CreateDocument(intent.getStringExtra("mime") ?: "application/octet-stream")) { u ->
            if (u != null) { val ok = runCatching { contentResolver.openOutputStream(u)!!.use { o -> f.inputStream().use { it.copyTo(o) } } }.isSuccess; Toast.makeText(this, if (ok) Words.of(this, "Saved.", "저장했어요.") else Words.of(this, "Couldn't save.", "저장하지 못했어요."), Toast.LENGTH_SHORT).show() }
            finish()
        }
        if (state == null) pick.launch(f.name)
    }
}
