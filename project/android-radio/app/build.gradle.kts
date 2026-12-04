abstract class ExportHomepagePreview : Exec() {
    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty
}

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

val firebaseConfigFile = layout.projectDirectory.file("google-services.json").asFile
val firebaseConfigured = firebaseConfigFile.isFile
if (firebaseConfigured) {
    pluginManager.apply("com.google.gms.google-services")
}

val useFirebaseWishRelayInDebug = providers.gradleProperty("wishRelay.useFirebaseInDebug")
    .map(String::toBooleanStrict)
    .orElse(false)
    .get()
val useHomepagePreviewData = providers.gradleProperty("publicRadio.usePreviewData").map(String::toBooleanStrict).orElse(false).get()
val firebaseFunctionsRegion = providers.gradleProperty("firebase.functions.region")
    .orElse("europe-west3")
    .get()
require(firebaseFunctionsRegion.matches(Regex("[a-z]+(-[a-z]+)+[0-9]"))) {
    "firebase.functions.region muss eine gültige Firebase-Functions-Region sein."
}
val firebaseFunctionsEmulatorHost = providers.gradleProperty("firebase.functions.emulatorHost").orElse("").get()
val firebaseFunctionsEmulatorPort = providers.gradleProperty("firebase.functions.emulatorPort").orElse("5001").get().toInt()
val firebaseAuthEmulatorHost = providers.gradleProperty("firebase.auth.emulatorHost").orElse("").get()
val firebaseAuthEmulatorPort = providers.gradleProperty("firebase.auth.emulatorPort").orElse("9099").get().toInt()
val firebaseFirestoreEmulatorHost = providers.gradleProperty("firebase.firestore.emulatorHost").orElse("").get()
val firebaseFirestoreEmulatorPort = providers.gradleProperty("firebase.firestore.emulatorPort").orElse("8080").get().toInt()
val firebaseEmulatorNetwork = providers.gradleProperty("firebase.emulatorNetwork").map(String::toBooleanStrict).orElse(false).get()

val releaseVersionName = providers.gradleProperty("release.versionName").get()
val releaseVersionCode = providers.gradleProperty("release.versionCode").get().toInt()
val wishRelayBaseUrl = providers.gradleProperty("wishRelay.baseUrl").orElse("").get()
require(wishRelayBaseUrl.isBlank() || wishRelayBaseUrl.startsWith("https://", ignoreCase = true)) {
    "wishRelay.baseUrl muss eine HTTPS-Adresse sein."
}

android {
    namespace = "de.solvex.radiomischwerk"
    compileSdk {
        version = release(androidCommon.versions.compileSdk.get().toInt()) {
            minorApiLevel = libs.versions.compileSdkMinor.get().toInt()
        }
    }

    defaultConfig {
        applicationId = "de.solvex.radiomischwerk"
        minSdk = androidCommon.versions.minSdk.get().toInt()
        targetSdk = androidCommon.versions.targetSdk.get().toInt()
        versionCode = releaseVersionCode
        versionName = releaseVersionName
        buildConfigField("String", "WISH_RELAY_BASE_URL", "\"${wishRelayBaseUrl.replace("\\", "\\\\").replace("\"", "\\\"")}\"")
        buildConfigField("boolean", "FIREBASE_CONFIGURED", firebaseConfigured.toString())
        buildConfigField("boolean", "PUBLIC_RADIO_USE_PREVIEW_DATA", "false")
        buildConfigField("String", "FIREBASE_FUNCTIONS_REGION", "\"$firebaseFunctionsRegion\"")
        buildConfigField("boolean", "WISH_RELAY_USE_FIREBASE_IN_DEBUG", useFirebaseWishRelayInDebug.toString())
        buildConfigField("String", "FIREBASE_FUNCTIONS_EMULATOR_HOST", "\"$firebaseFunctionsEmulatorHost\"")
        buildConfigField("int", "FIREBASE_FUNCTIONS_EMULATOR_PORT", firebaseFunctionsEmulatorPort.toString())
        buildConfigField("String", "FIREBASE_AUTH_EMULATOR_HOST", "\"$firebaseAuthEmulatorHost\"")
        buildConfigField("int", "FIREBASE_AUTH_EMULATOR_PORT", firebaseAuthEmulatorPort.toString())
        buildConfigField("String", "FIREBASE_FIRESTORE_EMULATOR_HOST", "\"$firebaseFirestoreEmulatorHost\"")
        buildConfigField("int", "FIREBASE_FIRESTORE_EMULATOR_PORT", firebaseFirestoreEmulatorPort.toString())

        testInstrumentationRunner = "de.solvex.radiomischwerk.PlaybackTestRunner"
    }

    buildTypes {
        debug {
            manifestPlaceholders["radioNetworkSecurity"] = if (firebaseEmulatorNetwork) "@xml/radio_emulator_network_security" else "@xml/radio_network_security"
            buildConfigField("boolean", "PUBLIC_RADIO_USE_PREVIEW_DATA", useHomepagePreviewData.toString())
        }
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
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

if (useHomepagePreviewData) {
    val exportHomepagePreview = tasks.register<ExportHomepagePreview>("exportHomepagePreview") {
        outputDirectory.set(layout.buildDirectory.dir("generated/homepagePreviewAssets"))
        workingDir(rootProject.projectDir)
        commandLine("node", "tools/export-android-preview.cjs")
        inputs.files(rootProject.file("firebase/hosting/preview/index.html"),
            rootProject.file("firebase/functions/content-contract.js"),
            rootProject.file("firebase/hosting/preview/team-preview-data.js"), rootProject.file("tools/export-android-preview.cjs"))
        // Datum und zulässige Wochen werden bei jedem beauftragten Vorschau-Build neu bestimmt.
        outputs.upToDateWhen { false }
    }
    androidComponents.onVariants(androidComponents.selector().withBuildType("debug")) { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(exportHomepagePreview, ExportHomepagePreview::outputDirectory)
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
    implementation(project(":core-station"))
    implementation(project(":core-relay"))
    implementation(project(":core-playback"))
    implementation(project(":core-player-ui"))
    implementation(project(":core-wishbox"))
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.appcheck)
    implementation(libs.firebase.appcheck.playintegrity)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.runtime)
    implementation(libs.androidx.compose.runtime.saveable)
    implementation(libs.androidx.core.splashscreen)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.core)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.media3.session)
    androidTestImplementation(libs.kotlinx.coroutines.core)
    androidTestImplementation(libs.firebase.auth)
    androidTestImplementation(libs.firebase.firestore)
    androidTestImplementation(libs.kotlinx.coroutines.play.services)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
    debugImplementation(libs.firebase.appcheck.debug)
}
