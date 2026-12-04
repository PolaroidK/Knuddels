plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "de.solvex.radiomischwerk.data.station"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = androidCommon.versions.compileSdkMinor.get().toInt() } }
    defaultConfig { minSdk = androidCommon.versions.wearMinSdk.get().toInt() }
}

dependencies {
    implementation(project(":core:model"))
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.kotlinx.serialization.json)
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.functions)
    implementation(libs.firebase.auth)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
