package de.solvex.radiomischwerk.buildlogic

import javax.imageio.ImageIO
import org.gradle.api.DefaultTask
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

abstract class GenerateStoreIcon : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sourceFiles: ConfigurableFileCollection
    @get:OutputDirectory abstract val assetsDirectory: DirectoryProperty

    @TaskAction fun generate() {
        val output = assetsDirectory.get().asFile
        output.deleteRecursively()
        val source = sourceFiles.files.singleOrNull { it.isFile } ?: return
        val image = checkNotNull(ImageIO.read(source)) { "Das Store-Icon ist kein lesbares Bild." }
        check(image.width == image.height && image.width >= 512) { "Das Store-Icon muss quadratisch und mindestens 512 Pixel groß sein." }
        output.mkdirs()
        source.copyTo(output.resolve("store-icon.png"))
    }
}
