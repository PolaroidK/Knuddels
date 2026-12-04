package de.solvex.radiomischwerk.buildlogic

import com.android.build.api.variant.ApplicationAndroidComponentsExtension
import org.gradle.api.Plugin
import org.gradle.api.Project

class StoreAssetsPlugin : Plugin<Project> {
    override fun apply(project: Project) {
        project.pluginManager.withPlugin("com.android.application") {
            val components = project.extensions.getByType(ApplicationAndroidComponentsExtension::class.java)
            val changelog = project.tasks.register("generateChangelogAsset", GenerateStoreText::class.java) {
                sourceFiles.from(project.rootProject.file("CHANGELOG.md"))
                kind.set("changelog")
                assetsDirectory.set(project.layout.buildDirectory.dir("generated/store/changelog"))
            }
            val icon = project.tasks.register("generateStoreIconAsset", GenerateStoreIcon::class.java) {
                sourceFiles.from(project.rootProject.file("assets/icons/mischwerk-store.png"))
                assetsDirectory.set(project.layout.buildDirectory.dir("generated/store/icon"))
            }
            components.onVariants { variant ->
                variant.sources.assets?.addGeneratedSourceDirectory(changelog, GenerateStoreText::assetsDirectory)
                variant.sources.assets?.addGeneratedSourceDirectory(icon, GenerateStoreIcon::assetsDirectory)
            }
            if (project.name == "android") {
                val description = project.tasks.register("generateDescriptionAsset", GenerateStoreText::class.java) {
                    sourceFiles.from(project.rootProject.file("UEBERBLICK.md"))
                    kind.set("description")
                    assetsDirectory.set(project.layout.buildDirectory.dir("generated/store/description"))
                }
                val screenshots = project.tasks.register("generateScreenshotAssets", GenerateStoreScreenshots::class.java) {
                    sourceFiles.from(project.fileTree("../docs/screenshots/store") { include("*.webp") })
                    assetsDirectory.set(project.layout.buildDirectory.dir("generated/store/screenshots"))
                }
                components.onVariants { variant ->
                    variant.sources.assets?.addGeneratedSourceDirectory(description, GenerateStoreText::assetsDirectory)
                    variant.sources.assets?.addGeneratedSourceDirectory(screenshots, GenerateStoreScreenshots::assetsDirectory)
                }
                project.tasks.register("captureStoreScreenshots") {
                    group = "verification"
                    dependsOn(project.rootProject.tasks.named("captureStoreScreenshots"))
                }
            }
        }
    }
}
