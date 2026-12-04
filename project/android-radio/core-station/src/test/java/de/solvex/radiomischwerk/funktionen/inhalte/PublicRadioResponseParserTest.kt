package de.solvex.radiomischwerk.funktionen.inhalte

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.PublicDataState
import org.junit.Assert.*
import org.junit.Test

class PublicRadioResponseParserTest {
    private val profile = mapOf("id" to "profile-1", "nick" to "Beispielmitglied", "functions" to listOf("Inhaber", "Moderator"),
        "gender" to "female", "about" to "Über mich mit Umlauten: schön.", "music" to "Indie und Pop", "photo" to "")
    private val team = mapOf("ready" to true, "revision" to 1, "moderators" to emptyList<Any>(), "profiles" to listOf(profile), "profileRevision" to 4)
    private val entry = mapOf("id" to "mw_20261109_1", "date" to "2026-11-10", "start" to "22:00", "end" to "", "kind" to "live",
        "timing" to "openEnd", "moderator" to "Beispielmoderation", "topic" to "Nachtsendung", "until" to 29_906_040L)
    private fun schedule(item: Map<String, Any>) = mapOf("ready" to true, "week" to "2026-11-09", "revision" to 2, "entries" to listOf(item))

    @Test fun profilesAreUsedAndSurviveTheCache() {
        val result = PublicRadioResponseParser.team(team)
        assertEquals("Beispielmitglied", result.profiles.single().nick)
        assertEquals(listOf("Inhaber", "Moderator"), result.profiles.single().functions)
        assertEquals(4, result.profileRevision)
        val cached = PublicRadioCacheCodec.decode(PublicRadioCacheCodec.encode(PublicRadioCacheSnapshot(
            team = PublicDataState(data = result, updatedAtEpochMillis = 1234))))
        assertEquals(result, cached.team!!.data)
    }

    @Test fun missingProfilesAndOlderCacheFormatsAreRejectedButExplicitEmptyProfilesStayEmpty() {
        val withoutProfiles = mapOf("ready" to true, "revision" to 1, "moderators" to listOf(mapOf("nick" to "Alter Nick")))
        assertTrue(runCatching { PublicRadioResponseParser.team(withoutProfiles) }.isFailure)
        assertTrue(PublicRadioResponseParser.team(withoutProfiles + ("profiles" to emptyList<Any>())).profiles.isEmpty())
        val old = """{"version":1,"team":{"ready":true,"revision":1,"moderators":["Alter Nick"],"updatedAt":1234},"weeks":[]}"""
        assertTrue(runCatching { PublicRadioCacheCodec.decode(old) }.isFailure)
        val second = """{"version":2,"team":{"ready":true,"revision":1,"moderators":[{"nick":"Alter Nick"}],"profiles":[],"updatedAt":1234},"weeks":[]}"""
        assertTrue(runCatching { PublicRadioCacheCodec.decode(second) }.isFailure)
        assertTrue(runCatching { PublicRadioCacheCodec.decode(second.replace("\"version\":2", "\"version\":3")) }.isSuccess)
    }

    @Test fun currentStringScheduleIdsAndUntilSurviveNetworkAndCacheWhileNumericLegacyIdsRemainReadable() {
        val result = PublicRadioResponseParser.schedule(schedule(entry), "2026-11-09")
        assertEquals("mw_20261109_1", result.entries.single().id)
        assertEquals(29_906_040L, result.entries.single().until)
        val cached = PublicRadioCacheCodec.decode(PublicRadioCacheCodec.encode(PublicRadioCacheSnapshot(weeks = mapOf(
            result.week to PublicDataState(data = result, updatedAtEpochMillis = 1234)))))
        assertEquals(result, cached.weeks.getValue(result.week).data)
        assertEquals("7", PublicRadioResponseParser.schedule(schedule(entry + ("id" to 7)), result.week).entries.single().id)
    }

    @Test fun malformedProfilesAndScheduleFieldsAreRejectedAndUnsafePhotosUseTheLocalFallback() {
        listOf(profile + ("nick" to "x".repeat(51)), profile + ("functions" to listOf(123)), profile + ("gender" to "wrong"),
            profile + ("about" to "x".repeat(1201))).forEach { invalid ->
            assertTrue(runCatching { PublicRadioResponseParser.team(team + ("profiles" to listOf(invalid))) }.isFailure)
        }
        assertEquals("", PublicRadioResponseParser.team(team + ("profiles" to listOf(profile + ("photo" to "http://localhost/private")))).profiles.single().photo)
        listOf(entry + ("id" to 1.5), entry + ("id" to "../path"), entry + ("date" to "2026-11-32"),
            entry + ("until" to "123")).forEach { invalid ->
            assertTrue(runCatching { PublicRadioResponseParser.schedule(schedule(invalid), "2026-11-09") }.isFailure)
        }
    }
}
