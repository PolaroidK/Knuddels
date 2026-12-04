plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "de.solvex.radiomischwerk.data.relay"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = androidCommon.versions.compileSdkMinor.get().toInt() } }
    defaultConfig { minSdk = androidCommon.versions.wearMinSdk.get().toInt() }
}

dependencies {
    implementation(project(":core:model"))
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.functions)
    implementation(libs.firebase.firestore)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.kotlinx.serialization.json)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
