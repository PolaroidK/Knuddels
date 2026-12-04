plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

// Funktionstests (Stufe 3) im Paket de.solvex.radiomischwerk.funktionen.<einheit> laufen nur mit -Pfunktionen.
apply(from = rootProject.file("../gradle/funktionstests.gradle"))

android {
    namespace = "de.solvex.radiomischwerk.feature.wishbox"
    compileSdk { version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = libs.versions.compileSdkMinor.get().toInt() } }
    defaultConfig {
        minSdk = androidCommon.versions.minSdk.get().toInt()
    }
    buildFeatures { compose = true }
}

dependencies {
    implementation(project(":core-design"))
    implementation(project(":core-model"))
    implementation(project(":core-relay"))
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.play.services.wearable)
    implementation(libs.kotlinx.coroutines.core)
    testImplementation(libs.junit)
}
