pluginManagement {
    includeBuild("build-logic")
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    versionCatalogs {
        // Gemeinsame Plattformwerte (minSdk, compileSdk, targetSdk, Java) aller Android-Bereiche.
        create("androidCommon") {
            from(files("../gradle/android.versions.toml"))
        }
    }
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "Radio MischWerk"
include(":app")
include(":wear")
include(":core-design")
include(":core-model")
include(":core-station")
include(":core-relay")
include(":core-playback")
include(":core-player-ui")
include(":core-player-wear-ui")
include(":core-wishbox")
