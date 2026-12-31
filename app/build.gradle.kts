plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "kr.signjubo.app"
    compileSdk = 35
    defaultConfig { applicationId = "kr.signjubo.app"; minSdk = 26; targetSdk = 35; versionCode = 12; versionName = "2.5.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner" }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("debug") /* 시험 배포용. 스토어에 올릴 땐 내 서명 키로 바꾼다 */ } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    androidResources { ignoreAssetsPattern = "!.git:!*~" }
}
dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.exifinterface:exifinterface:1.3.7")
    val cx = "1.4.1"
    implementation("androidx.camera:camera-camera2:$cx"); implementation("androidx.camera:camera-lifecycle:$cx"); implementation("androidx.camera:camera-view:$cx")
}
