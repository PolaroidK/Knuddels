plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

val releaseVersionName = providers.gradleProperty("release.versionName").get()
val releaseVersionCode = providers.gradleProperty("release.versionCode").get().toInt()

android {
    namespace = "de.solvex.radiomischwerk"
    compileSdk {
        version = release(androidCommon.versions.compileSdk.get().toInt()) {
            minorApiLevel = libs.versions.compileSdkMinor.get().toInt()
        }
    }

    defaultConfig {
        applicationId = "de.solvex.radiomischwerk"
        minSdk = libs.versions.wearMinSdk.get().toInt()
        targetSdk = androidCommon.versions.targetSdk.get().toInt()
        versionCode = releaseVersionCode
        versionName = releaseVersionName

    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.toVersion(androidCommon.versions.java.get())
        targetCompatibility = JavaVersion.toVersion(androidCommon.versions.java.get())
    }
    useLibrary("wear-sdk")
    buildFeatures {
        compose = true
    }
}

// Gemeinsame Bausteine: Grundtest (Stufe 2), Versionsschema und Release-Signierung.
apply(from = rootProject.file("../gradle/android-grundtest.gradle"))
apply(from = rootProject.file("../gradle/android-release.gradle"))
// Store-Inhalte im Paket (Baustein android-store-inhalte); das gemeinsame Store-Icon liegt unter assets/icons/.
extra["storeIcon"] = rootProject.file("assets/icons/mischwerk-store.png").path
apply(from = rootProject.file("../gradle/android-store-inhalte.gradle"))

dependencies {
    implementation(project(":core-design"))
    implementation(project(":core-model"))
    implementation(project(":core-player-wear-ui"))
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.runtime)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.wear)
    implementation(libs.play.services.wearable)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
