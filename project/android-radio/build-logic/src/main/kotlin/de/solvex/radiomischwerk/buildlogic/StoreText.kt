package de.solvex.radiomischwerk.buildlogic

/** Klartext des gemeinsamen APK-Importvertrags; keine zweite Inhaltsquelle. */
internal fun plainText(value: String): String = value
    .replace(Regex("""\*\*(.+?)\*\*"""), "$1")
    .replace(Regex("""\[([^]]+)]\([^)]*\)"""), "$1")
    .replace("`", "")
    .replace(Regex("""\s+"""), " ")
    .trim()

internal fun descriptionText(readme: String): String {
    val lines = readme.lines()
    val start = lines.indexOfFirst { it.trim() == "## Beschreibung" }
    if (start < 0) return ""
    val blocks = mutableListOf<StringBuilder?>()
    lines.drop(start + 1).takeWhile { !it.startsWith("## ") }.forEach { raw ->
        val line = raw.trim()
        when {
            line.startsWith("#") -> Unit
            line.isEmpty() -> if (blocks.lastOrNull() != null) blocks.add(null)
            line.startsWith("- ") || line.startsWith("* ") -> blocks.add(StringBuilder("- ").append(line.drop(2)))
            blocks.lastOrNull() == null -> blocks.add(StringBuilder(line))
            else -> blocks.last()!!.append(' ').append(line)
        }
    }
    return blocks.joinToString("\n") { plainText(it?.toString().orEmpty()) }.trim()
}

internal fun changelogText(changelog: String): String {
    val lines = changelog.lines()
    val start = lines.indexOfFirst { it.startsWith("## ") }
    if (start < 0) return ""
    val bullets = mutableListOf<StringBuilder>()
    lines.drop(start + 1).takeWhile { !it.startsWith("## ") }.forEach { raw ->
        val line = raw.trim()
        when {
            line.isEmpty() || line.startsWith("#") -> Unit
            line.startsWith("- ") || line.startsWith("* ") -> bullets.add(StringBuilder(line.drop(2)))
            else -> bullets.lastOrNull()?.append(' ')?.append(line)
        }
    }
    // Einen leeren aktuellen Abschnitt niemals durch ältere Versionsnotizen ersetzen.
    return bullets.map { plainText(it.toString()) }.filter { it.isNotEmpty() }.joinToString("\n") { "- $it" }
}
