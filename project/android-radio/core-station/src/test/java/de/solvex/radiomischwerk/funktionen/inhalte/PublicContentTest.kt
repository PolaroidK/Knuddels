package de.solvex.radiomischwerk.funktionen.inhalte

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.test.*
import org.junit.Assert.*
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PublicContentTest {
    private fun page(id: String, revision: Long) = PublicPageContent(id, revision, "Überschrift $revision", "Absatz eins.\n\nAbsatz zwei.")
    private fun rich(type: String = "paragraph", text: String = "Musik") = mapOf("version" to 1, "blocks" to listOf(
        if (type == "paragraph") mapOf("type" to type, "runs" to listOf(mapOf("text" to text, "strong" to true, "em" to true)))
        else mapOf("type" to type, "items" to listOf(mapOf("runs" to listOf(mapOf("text" to text)))))))

    @Test fun acceptsAllNativeBlockTypesAndPreservesFormattingAndLineBreaks() {
        val paragraph = PublicContentParser.rich(rich(text = "Grüße\nMusik"), 1200)
        assertEquals("Grüße\nMusik", paragraph.plain)
        assertTrue(paragraph.blocks.single().items.single().single().strong)
        assertTrue(paragraph.blocks.single().items.single().single().em)
        listOf("bulletList", "orderedList").forEach { assertEquals(it, PublicContentParser.rich(rich(it), 300).blocks.single().type) }
        assertEquals("eins\n\nzwei", RichContent.fromPlain("eins\r\n\r\nzwei").plain)
    }
    @Test fun enforcesTheLeadingContractAndRejectsHtmlNodesUnknownFieldsAndInvalidRevisions() {
        for (bad in listOf(rich("html"), rich(text = "x".repeat(301)), rich(text = "\u0000"),
            rich() + ("html" to "<b>Text</b>"), mapOf("version" to 2, "blocks" to emptyList<Any>()))) {
            assertThrows(IllegalArgumentException::class.java) { PublicContentParser.rich(bad, 300) }
        }
        listOf(-1, Double.NaN, .5, 9_007_199_254_740_992L).forEach {
            assertThrows(IllegalArgumentException::class.java) { PublicContentParser.number(it) }
        }
        PUBLIC_PAGE_IDS.forEach { id ->
            val source = PublicContentParser.encode(page(id, 4))
            assertEquals(page(id, 4), PublicContentParser.page(source, id))
        }
        assertEquals(300, PublicContentParser.rich(rich(text = "ö".repeat(300)), 300).plain.length)
    }
    @Test fun cacheRoundTripPreservesPagesFormattedProfilesDeletionAndIndependentTeamRevision() {
        val content = PublicContentParser.rich(rich(), 1200)
        val member = PublicTeamMember("Test", about = content.plain, aboutContent = content)
        val snapshot = PublicRadioCacheSnapshot(PublicDataState(PublicTeam(true, 1, listOf(member), 1, 7),
            updatedAtEpochMillis = 1), pages = PUBLIC_PAGE_IDS.associateWith { page(it, 3) })
        val restored = PublicRadioCacheCodec.decode(PublicRadioCacheCodec.encode(snapshot))
        assertEquals(snapshot.pages, restored.pages)
        assertEquals(snapshot.team!!.data, restored.team!!.data)
        val deleted = snapshot.copy(team = snapshot.team.copy(data = snapshot.team.data!!.copy(profiles = emptyList(), contentRevision = 8)))
        assertTrue(PublicRadioCacheCodec.decode(PublicRadioCacheCodec.encode(deleted)).team!!.data!!.profiles.isEmpty())
    }
    @Test fun signalsDuringARequestTriggerAnotherReadAndNeverRollBackNewerPagesOrTeam() = runTest {
        val signals = MutableSharedFlow<PublicContentRevisions>(extraBufferCapacity = 10)
        var revision = 0L
        var gate: CompletableDeferred<Unit>? = null
        var calls = 0
        val source = object : PublicRadioDataSource {
            override fun observeContentRevisions() = signals
            override suspend fun getSchedule(monday: String) = PublicSchedule(monday, true, 0, emptyList())
            override suspend fun getTeam() = PublicTeam(true, 0, profiles = emptyList(), contentRevision = revision)
            override suspend fun getPageContent(pageId: String): PublicPageContent {
                val captured = revision
                if (pageId == "start") { calls++; gate?.await() }
                return page(pageId, captured)
            }
        }
        val repo = CachedPublicRadioRepository(source, EmptyPublicRadioCache, backgroundScope) { 1_794_309_600_000 }
        repo.setForeground(true); runCurrent()
        assertEquals(6, repo.pages.value.size)
        gate = CompletableDeferred(); revision = 1
        signals.emit(PublicContentRevisions(PUBLIC_PAGE_IDS.associateWith { revision }, revision)); runCurrent()
        revision = 2
        signals.emit(PublicContentRevisions(PUBLIC_PAGE_IDS.associateWith { revision }, revision)); runCurrent()
        gate!!.complete(Unit); gate = null; runCurrent(); advanceTimeBy(501); runCurrent()
        assertEquals(2L, repo.pages.value.getValue("start").revision)
        assertEquals(2L, repo.team.value.data!!.contentRevision)
        assertTrue(calls >= 3)
        revision = 1
        repo.getPageContent("start")
        assertEquals(2L, repo.pages.value.getValue("start").revision)
        repo.setForeground(false)
    }
    @Test fun failuresRetainOfflineContentAndForegroundRestartReloadsWithoutTheMinuteCache() = runTest {
        var revision = 0L
        var fail = false
        var teamCalls = 0
        val store = object : PublicRadioCache {
            var saved = PublicRadioCacheSnapshot()
            override suspend fun load() = saved
            override suspend fun save(snapshot: PublicRadioCacheSnapshot) { saved = snapshot }
        }
        val source = object : PublicRadioDataSource {
            override suspend fun getSchedule(monday: String) = PublicSchedule(monday, true, 0, emptyList())
            override suspend fun getTeam(): PublicTeam { teamCalls++; check(!fail); return PublicTeam(true, 0, emptyList(), contentRevision = revision) }
            override suspend fun getPageContent(pageId: String): PublicPageContent { check(!fail); return page(pageId, revision) }
        }
        val repo = CachedPublicRadioRepository(source, store, backgroundScope) { 1_794_309_600_000 }
        repo.setForeground(true); runCurrent(); repo.setForeground(false)
        fail = true
        val restarted = CachedPublicRadioRepository(source, store, backgroundScope) { 1_794_309_600_001 }
        restarted.setForeground(true); runCurrent()
        assertEquals(0L, restarted.pages.value.getValue("start").revision)
        assertNotNull(restarted.team.value.data)
        fail = false; revision = 1
        advanceTimeBy(10_001); runCurrent()
        assertEquals(1L, restarted.pages.value.getValue("start").revision)
        assertEquals(1L, restarted.team.value.data!!.contentRevision)
        assertTrue(teamCalls >= 3)
        restarted.setForeground(false)
    }

    @Test fun listenerErrorsReconnectAfterFiveSecondsAndStopWhenHidden() = runTest {
        var revision = 0L
        var connections = 0
        var active = false
        val source = object : PublicRadioDataSource {
            override fun observeContentRevisions() = flow {
                connections++; active = true
                try {
                    if (connections == 1) error("Künstlicher Listenerfehler")
                    emit(PublicContentRevisions(PUBLIC_PAGE_IDS.associateWith { revision }, revision))
                    awaitCancellation()
                } finally { active = false }
            }
            override suspend fun getSchedule(monday: String) = PublicSchedule(monday, true, 0, emptyList())
            override suspend fun getTeam() = PublicTeam(true, 0, emptyList(), contentRevision = revision)
            override suspend fun getPageContent(pageId: String) = page(pageId, revision)
        }
        val repo = CachedPublicRadioRepository(source, EmptyPublicRadioCache, backgroundScope) { 1_794_309_600_000 }
        repo.setForeground(true); runCurrent(); assertEquals(1, connections)
        revision = 1
        advanceTimeBy(5_001); runCurrent()
        assertEquals(2, connections); assertEquals(1L, repo.pages.value.getValue("team").revision)
        assertTrue(active)
        repo.setForeground(false); runCurrent(); assertFalse(active)
        revision = 2
        advanceTimeBy(30_000); runCurrent(); assertEquals(2, connections)
        repo.setForeground(true); runCurrent()
        assertEquals(2L, repo.pages.value.getValue("start").revision)
        repo.setForeground(false)
    }

    @Test fun teamPhotoExchangeRemovalAndLargeStructuredCacheRemainValid() {
        val first = "https://firebasestorage.googleapis.com/v0/b/radio-mischwerk.firebasestorage.app/o/team-profiles%2Ftest%2Fa.webp?alt=media&token=00000000-0000-0000-0000-000000000001"
        val profile = mapOf("id" to "test", "nick" to "Test", "functions" to listOf("Moderator"), "gender" to "female", "about" to "", "music" to "", "photo" to first)
        fun response(photo: String) = PublicRadioResponseParser.team(mapOf("ready" to true, "revision" to 0,
            "contentRevision" to 3, "moderators" to emptyList<Any>(), "profiles" to listOf(profile + ("photo" to photo))))
        assertEquals(first, response(first).profiles.single().photo)
        val exchanged = first.replace("a.webp", "b.webp").replace("000001", "000002")
        assertEquals(exchanged, response(exchanged).profiles.single().photo)
        assertEquals("", response("").profiles.single().photo)
        val dense = RichContent((0 until 21).map { block -> ContentBlock("paragraph", listOf(
            List(if (block == 20) 1 else 300) { ContentRun("", strong = true, em = true) })) })
        val team = PublicTeam(true, 0, (0 until 5).map { index -> PublicTeamMember("Test $index", id = "test-$index",
            about = dense.plain, aboutContent = dense) }, contentRevision = 3)
        val snapshot = PublicRadioCacheSnapshot(PublicDataState(team, updatedAtEpochMillis = 1))
        val encoded = PublicRadioCacheCodec.encode(snapshot)
        assertTrue(encoded.length > 1_048_576)
        assertEquals(team, PublicRadioCacheCodec.decode(encoded).team!!.data)
    }

    @Test fun localPhotoDownloadsRequireAnExplicitDemoProjectAndExactEmulatorPort() {
        assertThrows(IllegalArgumentException::class.java) { PublicPhotoEmulator("radio-mischwerk", "http://10.0.2.2:19299") }
        assertThrows(IllegalArgumentException::class.java) { PublicPhotoEmulator("demo-radio-mischwerk-team", "http://example.com:19299") }
        val source = PublicPhotoEmulator("demo-radio-mischwerk-team", "http://10.0.2.2:19299")
        val local = "http://127.0.0.1:19299/v0/b/demo-radio-mischwerk-team.appspot.com/o/team-profiles%2Ftest%2Fa.webp?alt=media&token=00000000-0000-0000-0000-000000000001"
        assertEquals(local.replace("127.0.0.1", "10.0.2.2"), source.photo(local))
        assertNull(source.photo(local.replace(":19299", ":19199")))
        assertNull(source.photo(local.replace("team-profiles", "private")))
        assertNull(source.photo(local.replace("127.0.0.1", "example.com")))
    }

    @Test fun revisionSignalRequiresSchemaVersionOne() {
        val signal = mapOf("schemaVersion" to 1L, "pages" to mapOf("start" to 4L), "team" to 2L)
        assertEquals(4L, PublicContentParser.revisions(signal).pages.getValue("start"))
        assertTrue(runCatching { PublicContentParser.revisions(signal - "schemaVersion") }.isFailure)
        assertTrue(runCatching { PublicContentParser.revisions(signal + ("schemaVersion" to 2L)) }.isFailure)
        assertEquals(PUBLIC_PAGE_IDS.associateWith { 0L }, PublicContentParser.noRevisions().pages)
    }
}
