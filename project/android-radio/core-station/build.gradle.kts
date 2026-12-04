plugins {
    alias(libs.plugins.android.library)
}

// Funktionstests (Stufe 3) im Paket de.solvex.radiomischwerk.funktionen.<einheit> laufen nur mit -Pfunktionen.
apply(from = rootProject.file("../gradle/funktionstests.gradle"))

android {
    namespace = "de.solvex.radiomischwerk.data.station"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = libs.versions.compileSdkMinor.get().toInt() } }
    defaultConfig { minSdk = libs.versions.wearMinSdk.get().toInt() }
}

dependencies {
    implementation(project(":core-model"))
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
