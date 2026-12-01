plugins { `kotlin-dsl` }

group = "de.solvex.radiomischwerk.buildlogic"
layout.buildDirectory.set(layout.projectDirectory.dir("../../../../build/android-radio/build-logic"))

dependencies {
    implementation("com.android.tools.build:gradle:${libs.versions.agp.get()}")
    testImplementation(libs.junit)
}

gradlePlugin {
    plugins {
        register("storeAssets") {
            id = "radio.store-assets"
            implementationClass = "de.solvex.radiomischwerk.buildlogic.StoreAssetsPlugin"
        }
    }
}
