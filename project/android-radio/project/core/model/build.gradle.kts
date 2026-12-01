plugins {
    `java-library`
    alias(libs.plugins.kotlin.jvm)
}

kotlin {
    jvmToolchain(21)
}

java {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    compilerOptions.jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_11)
}

dependencies {
    api(libs.kotlinx.coroutines.core)
    testImplementation(libs.junit)
}

// Beide Laufzeiten prüfen dieselben Fälle und dieselben deutschen Android-Ressourcen.
tasks.test {
    val fixture = rootProject.file("firebase/test-support/schedule-display.tsv")
    val strings = rootProject.file("feature/player-ui/src/main/res/values/strings.xml")
    inputs.files(fixture, strings)
    systemProperty("schedule.fixture", fixture.absolutePath)
    systemProperty("schedule.strings", strings.absolutePath)
}
