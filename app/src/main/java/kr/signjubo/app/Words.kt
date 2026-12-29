package kr.signjubo.app

import android.content.Context

/** 화면(웹)에서 고른 언어를 네이티브 문구에도 쓴다. 기본은 영어 */
object Words {
    private fun p(c: Context) = c.getSharedPreferences("app", Context.MODE_PRIVATE)
    fun set(c: Context, lang: String) = p(c).edit().putString("lang", if (lang == "ko") "ko" else "en").apply()
    fun of(c: Context, en: String, ko: String) = if (p(c).getString("lang", "en") == "ko") ko else en
}
