// Top-level build file where you can add configuration options common to all sub-projects/modules.
import java.util.Properties
import java.security.KeyStore
import java.security.MessageDigest

plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.google.services) apply false
}

// Der Compiler löst relative Pfade nicht zuverlässig gegen den Projektordner
// auf. Vor dem Anwenden der Modul-Plugins einen absoluten Zwischenpfad setzen.
val kotlinCacheDirectory = rootDir.resolve("../../../build/android-radio/kotlin").canonicalFile
allprojects {
    extensions.extraProperties["kotlin.project.persistent.dir"] = kotlinCacheDirectory.absolutePath
}

val allowedProjectDependencies = mapOf(
    ":core:design" to emptySet(),
    ":core:model" to emptySet(),
    ":data:station" to setOf(":core:model"),
    ":data:relay" to setOf(":core:model"),
    ":feature:playback" to setOf(":core:design", ":core:model", ":data:station"),
    ":feature:player-ui" to setOf(":core:design", ":core:model"),
    ":feature:player-wear-ui" to setOf(":core:design", ":core:model"),
    ":feature:wishbox" to setOf(":core:design", ":core:model", ":data:relay"),
    ":android" to setOf(
        ":core:design", ":core:model", ":data:station", ":data:relay",
        ":feature:playback", ":feature:player-ui", ":feature:wishbox"
    ),
    ":wear" to setOf(":core:design", ":core:model", ":feature:player-wear-ui")
)

val verifyModuleDependencies = tasks.register("verifyModuleDependencies") {
    group = "verification"
    description = "Prüft die erlaubten direkten Abhängigkeiten zwischen Gradle-Modulen."
    doLast {
        val moduleProjects = subprojects.filter { it.buildFile.isFile }
        val actualModules = moduleProjects.map { it.path }.toSet()
        check(actualModules == allowedProjectDependencies.keys) {
            "Die Modul-Allowlist muss den Gradle-Modulen entsprechen. Module: $actualModules"
        }
        val violations = moduleProjects.flatMap { module ->
            val allowed = allowedProjectDependencies.getValue(module.path)
            val declarationConfiguration = Regex(".*(Implementation|Api|CompileOnly|RuntimeOnly)$", RegexOption.IGNORE_CASE)
            module.configurations
                .filter { declarationConfiguration.matches(it.name) }
                .flatMap { configuration ->
                    configuration.dependencies.withType(org.gradle.api.artifacts.ProjectDependency::class.java)
                        .map { dependency -> "${module.path} --${configuration.name}--> ${dependency.path}" }
                }
                .filter { edge ->
                    val target = edge.substringAfter("--").substringAfter("--> ")
                    target !in allowed
                }
        }
        check(violations.isEmpty()) {
            "Nicht erlaubte Modulabhängigkeiten:\n${violations.joinToString("\n")}"
        }
    }
}

subprojects {
    tasks.configureEach {
        if (name == "check" || name == "preBuild") {
            dependsOn(verifyModuleDependencies)
        }
    }
}

val releaseVersionName = providers.gradleProperty("release.versionName").get()
// Persönliche Ablage im tatsächlichen Windows-Dokumente-Ordner (Known Folder, auch bei Umleitung).
// Die Abfrage läuft erst, wenn ein Publish-Task sein Ziel benötigt; release.exportDir hat Vorrang.
val documentsDirectory = providers.provider {
    if (System.getProperty("os.name").startsWith("Windows")) {
        providers.exec {
            commandLine("powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                "[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Environment]::GetFolderPath('MyDocuments')")
        }.standardOutput.asText.get().trim().also {
            check(it.isNotBlank() && File(it).isAbsolute) { "Der Windows-Dokumente-Ordner konnte nicht ermittelt werden." }
        }
    } else {
        "${System.getProperty("user.home")}/Documents"
    }
}
val releaseExportDir = providers.gradleProperty("release.exportDir")
    .orElse(documentsDirectory.map { "$it/Releases/Android/Radio MischWerk" })
val keystorePropertiesFile = providers.environmentVariable("RADIO_SIGNING_PROPERTIES")
    .orNull?.let(rootProject::file) ?: rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.isFile) {
        keystorePropertiesFile.reader(Charsets.UTF_8).use { load(it) }
    }
}
val hasReleaseSigning = keystorePropertiesFile.isFile &&
    keystoreProperties.getProperty("storeFile")?.let(rootProject::file)?.isFile == true &&
    listOf("storePassword", "keyAlias", "keyPassword").all {
        !keystoreProperties.getProperty(it).isNullOrBlank()
    }

// Sämtliche temporären Gradle-Ausgaben werden im Stammverzeichnis gesammelt.
layout.buildDirectory = rootDir.resolve("../../../build/android-radio")
subprojects {
    layout.buildDirectory = rootProject.layout.buildDirectory.dir(name)
}

// Sync statt Copy: Das Zielverzeichnis enthält danach ausschließlich das aktuelle APK,
// damit keine APKs älterer Versionen liegen bleiben.
tasks.register<Sync>("packageAndroidRelease") {
    group = "distribution"
    description = "Legt das Android-Release-APK als Zwischenausgabe unter build/android-radio/dist/android/ ab."
    dependsOn(":android:assembleRelease")
    dependsOn("verifyReleaseSigning")
    from(layout.buildDirectory.dir("android/outputs/apk/release")) {
        include("*.apk")
        rename { "Radio MischWerk_${releaseVersionName}_APP.apk" }
    }
    into(rootDir.resolve("../../../build/android-radio/dist/android"))
}

tasks.register<Sync>("packageWearRelease") {
    group = "distribution"
    description = "Legt das Wear-Release-APK als Zwischenausgabe unter build/android-radio/dist/wear/ ab."
    dependsOn(":wear:assembleRelease")
    dependsOn("verifyReleaseSigning")
    from(layout.buildDirectory.dir("wear/outputs/apk/release")) {
        include("*.apk")
        rename { "Radio MischWerk_${releaseVersionName}_WATCH.apk" }
    }
    into(rootDir.resolve("../../../build/android-radio/dist/wear"))
}

val verifyReleaseSigning = tasks.register("verifyReleaseSigning") {
    group = "distribution"
    description = "Prüft die lokale Release-Signierung, bevor Release-APKs gebaut werden."
    doLast {
        check(hasReleaseSigning) {
            "Release-Signierung fehlt. Lege project/keystore.properties anhand der Beispieldatei an."
        }
        val expected = "3b4a029b8aec50d3a35e12c80a85f7672d14c82edda374f4f72a7af9d53b2907"
        val valid = runCatching {
            val file = rootProject.file(keystoreProperties.getProperty("storeFile"))
            val store = KeyStore.getInstance(file, keystoreProperties.getProperty("storePassword").toCharArray())
            val alias = keystoreProperties.getProperty("keyAlias")
            val certificate = store.getCertificate(alias) ?: return@runCatching false
            val digest = MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
                .joinToString("") { "%02x".format(it.toInt() and 0xff) }
            digest == expected && store.isKeyEntry(alias) &&
                store.getKey(alias, keystoreProperties.getProperty("keyPassword").toCharArray()) != null
        }.getOrDefault(false)
        check(valid) { "Die Release-Signierkonfiguration ist ungültig oder verwendet nicht das bestätigte Solvex-Zertifikat." }
    }
}
val verifyReleaseConfiguration = tasks.register<Exec>("verifyReleaseConfiguration") {
    group = "verification"
    description = "Verhindert Android-Releases ohne die vollständige Radio-MischWerk-Konfiguration."
    workingDir(rootDir)
    commandLine("node", "tools/check-android-release-config.cjs")
    doFirst {
        check(listOf("firebase.functions.emulatorHost", "firebase.auth.emulatorHost", "firebase.firestore.emulatorHost")
            .all { providers.gradleProperty(it).orElse("").get().isBlank() }) {
            "Release-Builds dürfen keine Firebase-Emulatorziele verwenden."
        }
        check(providers.gradleProperty("firebase.functions.region").orElse("europe-west3").get() == "europe-west3") {
            "Der Radio-MischWerk-Release muss die freigegebene Functions-Region verwenden."
        }
    }
}
subprojects {
    tasks.configureEach {
        val releasePackaging = setOf("assembleRelease", "packageRelease", "bundleRelease",
            "validateSigningRelease", "packageReleaseBundle", "signReleaseBundle")
        if (path.substringBeforeLast(':') in setOf(":android", ":wear") && name in releasePackaging) {
            dependsOn(verifyReleaseSigning)
        }
        if (path.substringBeforeLast(':') == ":android" && name in releasePackaging) {
            dependsOn(verifyReleaseConfiguration)
        }
    }
}

tasks.register<Copy>("publishAndroidRelease") {
    group = "distribution"
    description = "Legt das Android-Release unter <Dokumente>/Releases/Android/Radio MischWerk/App/ ab."
    dependsOn("packageAndroidRelease")
    from(rootDir.resolve("../../../build/android-radio/dist/android/Radio MischWerk_${releaseVersionName}_APP.apk"))
    into(releaseExportDir.map { File(it, "App") })
}

tasks.register<Copy>("publishWearRelease") {
    group = "distribution"
    description = "Legt das Wear-Release unter <Dokumente>/Releases/Android/Radio MischWerk/Watch/ ab."
    dependsOn("packageWearRelease")
    from(rootDir.resolve("../../../build/android-radio/dist/wear/Radio MischWerk_${releaseVersionName}_WATCH.apk"))
    into(releaseExportDir.map { File(it, "Watch") })
}

tasks.register<Exec>("captureStoreScreenshots") {
    group = "verification"
    description = "Erstellt App-/Wear-Layoutaufnahmen mit Beispieldaten im unsichtbaren Emulator."
    dependsOn(":android:assembleDebug", ":android:assembleDebugAndroidTest",
        ":feature:player-ui:assembleDebugAndroidTest", ":feature:player-wear-ui:assembleDebugAndroidTest")
    workingDir(rootDir)
    commandLine(listOf(
        providers.gradleProperty("screenshot.python").orElse("python").get(),
        "tools/capture_screenshots.py",
        "--avd", providers.gradleProperty("screenshot.avd").orElse("Pixel_9_Pro_XL").get(),
    ) + if (providers.gradleProperty("screenshot.storeOnly").orNull == "true") listOf("--store-only") else emptyList())
}

tasks.register<Exec>("verifyWearEmulator") {
    group = "verification"
    description = "Prüft die Begleitapp und synthetische Zustände unsichtbar auf Wear OS."
    dependsOn(":wear:assembleDebug", ":feature:player-wear-ui:assembleDebugAndroidTest")
    workingDir(rootDir)
    commandLine(providers.gradleProperty("screenshot.python").orElse("python").get(),
        "tools/verify_wear.py", "--avd", providers.gradleProperty("wear.avd").orElse("Codex_RadioWear_Verification").get())
}
