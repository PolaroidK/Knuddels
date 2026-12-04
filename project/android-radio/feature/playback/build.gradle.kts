plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "de.solvex.radiomischwerk.feature.playback"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = androidCommon.versions.compileSdkMinor.get().toInt() } }
    defaultConfig { minSdk = androidCommon.versions.wearMinSdk.get().toInt() }
}

dependencies {
    implementation(project(":core:design"))
    implementation(project(":core:model"))
    implementation(project(":data:station"))
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.androidx.media3.exoplayer)
    implementation(libs.androidx.media3.session)
    implementation(libs.play.services.wearable)
    implementation(libs.androidx.lifecycle.viewmodel.ktx)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
