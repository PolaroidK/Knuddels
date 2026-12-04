plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

abstract class PrepareDesignAssets : Exec() {
    @get:OutputDirectory abstract val resourceDirectory: DirectoryProperty
    @get:OutputDirectory abstract val assetDirectory: DirectoryProperty
}

val prepareSharedAssets = tasks.register<PrepareDesignAssets>("prepareSharedAssets") {
    inputs.dir(rootProject.file("assets"))
    inputs.file(rootProject.file("tools/prepare-assets.cjs"))
    resourceDirectory.set(layout.buildDirectory.dir("generated/shared-res"))
    assetDirectory.set(layout.buildDirectory.dir("generated/shared-assets"))
    commandLine("node", rootProject.file("tools/prepare-assets.cjs"), "--design")
}

android {
    namespace = "de.solvex.radiomischwerk.core.design"
    compileSdk {
        version = release(androidCommon.versions.compileSdk.get().toInt()) { minorApiLevel = androidCommon.versions.compileSdkMinor.get().toInt() }
    }
    defaultConfig { minSdk = androidCommon.versions.wearMinSdk.get().toInt() }
    buildFeatures { compose = true }
}

androidComponents.onVariants { variant ->
    variant.sources.res?.addGeneratedSourceDirectory(prepareSharedAssets, PrepareDesignAssets::resourceDirectory)
    variant.sources.assets?.addGeneratedSourceDirectory(prepareSharedAssets, PrepareDesignAssets::assetDirectory)
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    testImplementation(libs.junit)
}
