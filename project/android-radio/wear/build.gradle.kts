import java.util.Properties

plugins {
    id("radio.store-assets")
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

val releaseVersionName = providers.gradleProperty("release.versionName").get()
val releaseVersionCode = providers.gradleProperty("release.versionCode").get().toInt()
val keystorePropertiesFile = providers.environmentVariable("RADIO_SIGNING_PROPERTIES")
    .orNull?.let(rootProject::file) ?: rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.isFile) {
        keystorePropertiesFile.reader(Charsets.UTF_8).use { load(it) }
    }
}
val releaseStoreFile = keystoreProperties.getProperty("storeFile")?.let(rootProject::file)
val hasReleaseSigning = keystorePropertiesFile.isFile &&
    releaseStoreFile?.isFile == true &&
    listOf("storePassword", "keyAlias", "keyPassword").all {
        !keystoreProperties.getProperty(it).isNullOrBlank()
    }

android {
    namespace = "de.solvex.radiomischwerk"
    compileSdk {
        version = release(androidCommon.versions.compileSdk.get().toInt()) {
            minorApiLevel = androidCommon.versions.compileSdkMinor.get().toInt()
        }
    }

    defaultConfig {
        applicationId = "de.solvex.radiomischwerk"
        minSdk = androidCommon.versions.wearMinSdk.get().toInt()
        targetSdk = androidCommon.versions.targetSdk.get().toInt()
        versionCode = releaseVersionCode
        versionName = releaseVersionName

    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = releaseStoreFile
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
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

dependencies {
    implementation(project(":core:design"))
    implementation(project(":core:model"))
    implementation(project(":feature:player-wear-ui"))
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
