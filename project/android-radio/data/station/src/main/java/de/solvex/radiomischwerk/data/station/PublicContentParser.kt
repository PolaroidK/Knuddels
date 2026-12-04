package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.*

/** Grenzen und Feldtypen entsprechen dem führenden Webvertrag, einschließlich UTF-16-Längen. */
internal object PublicContentParser {
    private val controls = Regex("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]")
    fun number(value: Any?): Long = (value as? Number ?: error("Ungültige Revision")).let {
        it.toLong().also { n -> require(it.toDouble().isFinite() && it.toDouble() == n.toDouble() && n in 0..9_007_199_254_740_991L) }
    }
    private fun text(value: Any?, max: Int, multiline: Boolean = true, required: Boolean = false): String =
        (value as? String ?: error("Ungültiger Text")).also {
            require(it.length <= max && !controls.containsMatchIn(it) && (multiline || it.none { c -> c in "\r\n\t" }) && (!required || it.isNotBlank()))
        }
    private fun obj(value: Any?, keys: Set<String>): Map<*, *> = (value as? Map<*, *> ?: error("Ungültiger Inhalt"))
        .also { require(it.keys.all { key -> key in keys }) }
    fun rich(value: Any?, max: Int): RichContent {
        val root = obj(value, setOf("version", "blocks"))
        require(number(root["version"]) == 1L)
        var spans = 0
        var nodes = 0
        fun runs(value: Any?): List<ContentRun> = (value as? List<*> ?: error("Ungültige Textabschnitte")).also { require(it.size <= 300) }.map {
            val run = obj(it, setOf("text", "strong", "em"))
            require(++spans <= 6001)
            for (key in listOf("strong", "em")) require(!run.containsKey(key) || run[key] is Boolean)
            ContentRun(text(run["text"], max), run["strong"] == true, run["em"] == true)
        }
        val blocks = (root["blocks"] as? List<*> ?: error("Ungültige Blöcke")).also { require(it.size <= max + 1) }.map {
            val block = it as? Map<*, *> ?: error("Ungültiger Block")
            require(++nodes <= 6001)
            if (block["type"] == "paragraph") {
                obj(block, setOf("type", "runs")); ContentBlock("paragraph", listOf(runs(block["runs"])))
            } else {
                obj(block, setOf("type", "items")); val type = block["type"] as? String ?: error("Ungültiger Blocktyp")
                require(type == "bulletList" || type == "orderedList")
                ContentBlock(type, (block["items"] as? List<*> ?: error("Ungültige Liste")).also { require(it.size in 1..100) }.map { item ->
                    require(++nodes <= 6001); runs(obj(item, setOf("runs"))["runs"])
                })
            }
        }
        return RichContent(blocks).also { require(it.plain.length <= max) }
    }
    fun page(data: Map<*, *>, pageId: String): PublicPageContent {
        require(pageId in PUBLIC_PAGE_IDS && data["pageId"] == pageId && number(data["schemaVersion"]) == 1L)
        return PublicPageContent(pageId, number(data["revision"]), text(data["heading"], 160, false, true).trim(),
            text(data["intro"], 500).trim(), if (pageId == "start") text(data["welcomeHeading"], 160, false).trim() else "",
            if (pageId == "start") rich(data["welcomeContent"], 6000) else RichContent())
    }
    fun revisions(data: Map<*, *>): PublicContentRevisions {
        obj(data, setOf("schemaVersion", "pages", "team"))
        require(number(data["schemaVersion"]) == 1L)
        val pages = obj(data["pages"] ?: emptyMap<String, Any>(), PUBLIC_PAGE_IDS.toSet())
        return PublicContentRevisions(PUBLIC_PAGE_IDS.associateWith { number(pages[it] ?: 0) }, number(data["team"] ?: 0))
    }
    fun noRevisions() = PublicContentRevisions(PUBLIC_PAGE_IDS.associateWith { 0L }, 0L)
    fun encode(content: RichContent): Map<String, Any> = mapOf("version" to 1, "blocks" to content.blocks.map { block ->
        fun runs(values: List<ContentRun>) = values.map { mapOf("text" to it.text, "strong" to it.strong, "em" to it.em) }
        if (block.type == "paragraph") mapOf("type" to block.type, "runs" to runs(block.items.single()))
        else mapOf("type" to block.type, "items" to block.items.map { mapOf("runs" to runs(it)) })
    })
    fun encode(page: PublicPageContent): Map<String, Any> = mapOf("schemaVersion" to 1, "pageId" to page.pageId,
        "revision" to page.revision, "heading" to page.heading, "intro" to page.intro,
        "welcomeHeading" to page.welcomeHeading, "welcomeContent" to encode(page.welcomeContent))
}
