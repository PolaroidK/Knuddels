package de.solvex.radiomischwerk.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

abstract class GenerateStoreScreenshots : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sourceFiles: ConfigurableFileCollection
    @get:OutputDirectory abstract val assetsDirectory: DirectoryProperty

    @TaskAction fun generate() {
        val output = assetsDirectory.get().asFile
        output.deleteRecursively()
        val images = sourceFiles.files.filter { it.isFile && it.extension.lowercase() == "webp" }.sortedBy { it.name }
        check(images.size <= 8) { "Höchstens acht Store-Aufnahmen sind erlaubt." }
        if (images.isEmpty()) return
        val target = output.resolve("store-screenshots").apply { mkdirs() }
        images.forEach { source ->
            check(source.name.matches(Regex("[0-9]{2}_[a-z0-9_]+\\.webp"))) { "Ungültige Store-Bildreihenfolge: ${source.name}" }
            val bytes = source.readBytes()
            check(bytes.size >= 12 && String(bytes, 0, 4, Charsets.US_ASCII) == "RIFF" &&
                String(bytes, 8, 4, Charsets.US_ASCII) == "WEBP") { "Ungültige WEBP-Aufnahme: ${source.name}" }
            source.copyTo(target.resolve(source.name))
        }
    }
}
