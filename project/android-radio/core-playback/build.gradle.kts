plugins {
    alias(libs.plugins.android.library)
}

// Funktionstests (Stufe 3) im Paket de.solvex.radiomischwerk.funktionen.<einheit> laufen nur mit -Pfunktionen.
apply(from = rootProject.file("../gradle/funktionstests.gradle"))

android {
    namespace = "de.solvex.radiomischwerk.feature.playback"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = libs.versions.compileSdkMinor.get().toInt() } }
    defaultConfig { minSdk = libs.versions.wearMinSdk.get().toInt() }
}

dependencies {
    implementation(project(":core-design"))
    implementation(project(":core-model"))
    implementation(project(":core-station"))
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.androidx.media3.exoplayer)
    implementation(libs.androidx.media3.session)
    implementation(libs.play.services.wearable)
    implementation(libs.androidx.lifecycle.viewmodel.ktx)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
