// Top-level build file where you can add configuration options common to all sub-projects/modules.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.google.services) apply false
}

// Der Compiler löst relative Pfade nicht zuverlässig gegen den Projektordner
// auf. Vor dem Anwenden der Modul-Plugins einen absoluten Zwischenpfad setzen.
val kotlinCacheDirectory = rootDir.resolve("../../build/android-radio/kotlin").canonicalFile
allprojects {
    extensions.extraProperties["kotlin.project.persistent.dir"] = kotlinCacheDirectory.absolutePath
}

val allowedProjectDependencies = mapOf(
    ":core-design" to emptySet(),
    ":core-model" to emptySet(),
    ":core-station" to setOf(":core-model"),
    ":core-relay" to setOf(":core-model"),
    ":core-playback" to setOf(":core-design", ":core-model", ":core-station"),
    ":core-player-ui" to setOf(":core-design", ":core-model"),
    ":core-player-wear-ui" to setOf(":core-design", ":core-model"),
    ":core-wishbox" to setOf(":core-design", ":core-model", ":core-relay"),
    ":app" to setOf(
        ":core-design", ":core-model", ":core-station", ":core-relay",
        ":core-playback", ":core-player-ui", ":core-wishbox"
    ),
    ":wear" to setOf(":core-design", ":core-model", ":core-player-wear-ui")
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

// Die Kernmodule enthalten ausschließlich Funktionstests (Stufe 3), die funktionstests.gradle ohne
// -Pfunktionen ausschließt. Ein Testlauf ohne gefundene Tests gilt dort als bestanden, wie es der
// Gradle-Vertrag für Module ohne Treffer vorsieht.
subprojects {
    tasks.withType<Test>().configureEach {
        failOnNoDiscoveredTests.set(false)
    }
}

// Sämtliche temporären Gradle-Ausgaben werden im Stammverzeichnis gesammelt.
layout.buildDirectory = rootDir.resolve("../../build/android-radio")
subprojects {
    layout.buildDirectory = rootProject.layout.buildDirectory.dir(name)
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
        if (path.substringBeforeLast(':') == ":app" && name in releasePackaging) {
            dependsOn(verifyReleaseConfiguration)
        }
    }
}

tasks.register<Exec>("captureStoreScreenshots") {
    group = "verification"
    description = "Erstellt App-/Wear-Layoutaufnahmen mit Beispieldaten im unsichtbaren Emulator."
    dependsOn(":app:assembleDebug", ":app:assembleDebugAndroidTest",
        ":core-player-ui:assembleDebugAndroidTest", ":core-player-wear-ui:assembleDebugAndroidTest")
    workingDir(rootDir)
    commandLine(listOf(
        providers.gradleProperty("screenshot.python").orElse("python").get(),
        "tools/capture_screenshots.py",
        "--avd", providers.gradleProperty("screenshot.avd").orElse("Galaxy_S25_Ultra").get(),
    ) + if (providers.gradleProperty("screenshot.storeOnly").orNull == "true") listOf("--store-only") else emptyList())
}

tasks.register<Exec>("verifyWearEmulator") {
    group = "verification"
    description = "Prüft die Begleitapp und synthetische Zustände unsichtbar auf Wear OS."
    dependsOn(":wear:assembleDebug", ":core-player-wear-ui:assembleDebugAndroidTest")
    workingDir(rootDir)
    commandLine(providers.gradleProperty("screenshot.python").orElse("python").get(),
        "tools/verify_wear.py", "--avd", providers.gradleProperty("wear.avd").orElse("Codex_RadioWear_Verification").get())
}
