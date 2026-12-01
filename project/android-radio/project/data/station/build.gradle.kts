plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "de.solvex.radiomischwerk.data.station"
    compileSdk { version = release(36) { minorApiLevel = 1 } }
    defaultConfig { minSdk = 30 }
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
