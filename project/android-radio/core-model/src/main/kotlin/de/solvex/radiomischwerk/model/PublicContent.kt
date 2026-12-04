package de.solvex.radiomischwerk.model

/** Begrenzter Inhaltsvertrag aus functions/content-contract.js, ohne HTML oder Links. */
data class ContentRun(val text: String, val strong: Boolean = false, val em: Boolean = false)
data class ContentBlock(val type: String, val items: List<List<ContentRun>>)
data class RichContent(val blocks: List<ContentBlock> = emptyList()) {
    val plain: String get() = blocks.flatMap { it.items }.joinToString("\n") { runs -> runs.joinToString("") { it.text } }
    companion object {
        fun fromPlain(text: String) = RichContent(if (text.isEmpty()) emptyList() else
            text.replace("\r\n", "\n").replace('\r', '\n').split('\n').map { ContentBlock("paragraph", listOf(listOf(ContentRun(it)))) })
    }
}
data class PublicPageContent(val pageId: String, val revision: Long, val heading: String, val intro: String,
    val welcomeHeading: String = "", val welcomeContent: RichContent = RichContent())
data class PublicContentRevisions(val pages: Map<String, Long>, val team: Long)
val PUBLIC_PAGE_IDS = listOf("start", "team", "wunschbox", "sendeplan", "historie", "hoerercharts")
