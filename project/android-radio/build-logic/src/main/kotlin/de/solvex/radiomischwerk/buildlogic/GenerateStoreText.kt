package de.solvex.radiomischwerk.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

abstract class GenerateStoreText : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sourceFiles: ConfigurableFileCollection
    @get:Input abstract val kind: Property<String>
    @get:OutputDirectory abstract val assetsDirectory: DirectoryProperty

    @TaskAction fun generate() {
        val output = assetsDirectory.get().asFile
        output.deleteRecursively()
        val source = sourceFiles.files.singleOrNull { it.isFile }?.readText(Charsets.UTF_8).orEmpty()
        val description = kind.get() == "description"
        val text = if (description) descriptionText(source) else changelogText(source)
        if (text.isBlank()) {
            logger.lifecycle("Kein aktueller Store-Text für ${kind.get()}; das optionale Asset entfällt.")
            return
        }
        output.mkdirs()
        output.resolve(if (description) "store-description.txt" else "changelog.txt")
            .writeText(text + "\n", Charsets.UTF_8)
    }
}
