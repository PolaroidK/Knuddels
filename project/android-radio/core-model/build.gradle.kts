plugins {
    `java-library`
    alias(libs.plugins.kotlin.jvm)
}

// Funktionstests (Stufe 3) im Paket de.solvex.radiomischwerk.funktionen.<einheit> laufen nur mit -Pfunktionen.
apply(from = rootProject.file("../gradle/funktionstests.gradle"))

kotlin {
    jvmToolchain(libs.versions.jdk.get().toInt())
}

java {
    sourceCompatibility = JavaVersion.toVersion(androidCommon.versions.java.get())
    targetCompatibility = JavaVersion.toVersion(androidCommon.versions.java.get())
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    compilerOptions.jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.fromTarget(androidCommon.versions.java.get()))
}

dependencies {
    api(libs.kotlinx.coroutines.core)
    testImplementation(libs.junit)
}

// Beide Laufzeiten prüfen dieselben Fälle und dieselben deutschen Android-Ressourcen.
tasks.test {
    val fixture = rootProject.file("firebase/test-support/schedule-display.tsv")
    val strings = rootProject.file("core-player-ui/src/main/res/values/strings.xml")
    inputs.files(fixture, strings)
    systemProperty("schedule.fixture", fixture.absolutePath)
    systemProperty("schedule.strings", strings.absolutePath)
}
