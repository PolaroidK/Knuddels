package de.solvex.radiomischwerk

import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import com.google.firebase.FirebaseApp
import de.solvex.radiomischwerk.data.station.FirebaseRadioPublicDataSource
import de.solvex.radiomischwerk.data.station.FirebaseSongRatingsApi
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.flow.first
import de.solvex.radiomischwerk.model.PUBLIC_PAGE_IDS
import java.io.File

/** Ausschließlich ausdrücklich gestartete Live-Leseprüfung; keine Profil-, Plan- oder Wunschänderungen. */
class SharedFirebasePreviewReadTest {
    @Test fun publicPageContentAndRevisionSignalReachAndroidWithoutWriting(): Unit = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("androidContentLiveRead") == "true")
        assertTrue(BuildConfig.FIREBASE_CONFIGURED)
        assertFalse(BuildConfig.PUBLIC_RADIO_USE_PREVIEW_DATA)
        assertEquals("", BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST)
        assertEquals("", BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST)
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.getApps(context).firstOrNull() ?: FirebaseApp.initializeApp(context)!!
        assertEquals("radio-mischwerk", app.options.projectId)
        FirebaseAppCheckSetup.install(app)
        val source = FirebaseRadioPublicDataSource(app, BuildConfig.FIREBASE_FUNCTIONS_REGION)
        val pages = PUBLIC_PAGE_IDS.map { source.getPageContent(it) }
        val signal = withTimeout(10_000) { source.observeContentRevisions().first() }
        val team = source.getTeam()
        assertEquals(PUBLIC_PAGE_IDS, pages.map { it.pageId })
        pages.forEach { assertTrue(it.heading.isNotBlank() && it.revision >= 0) }
        val proof = JSONObject().put("project", "radio-mischwerk").put("readOnly", true)
            .put("pageCount", pages.size).put("teamContentRevision", team.contentRevision)
            .put("revisionSignalTeam", signal.team)
        pages.forEach { proof.put(it.pageId, JSONObject().put("revision", it.revision).put("heading", it.heading)) }
        File(context.filesDir, "android-content-live-read.json").writeText(proof.toString())
        Log.i("MischWerkContentRead", proof.toString())
    }
    @Test fun sharedProfilesAndAutomaticScheduleReachAndroid(): Unit = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("sharedFirebasePreview") == "true")
        assertTrue(BuildConfig.FIREBASE_CONFIGURED)
        assertFalse(BuildConfig.PUBLIC_RADIO_USE_PREVIEW_DATA)
        assertEquals("", BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST)
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.getApps(context).firstOrNull() ?: FirebaseApp.initializeApp(context)!!
        assertEquals("radio-mischwerk", app.options.projectId)
        FirebaseAppCheckSetup.install(app)
        val source = FirebaseRadioPublicDataSource(app, BuildConfig.FIREBASE_FUNCTIONS_REGION)
        val team = source.getTeam()
        val chartsVisible = FirebaseSongRatingsApi(app, BuildConfig.FIREBASE_FUNCTIONS_REGION).getVisibility()
        assertTrue(team.ready)
        assertEquals(2, team.profiles?.size)
        val monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY)
        var automaticEntries = 0
        for (offset in -1L..1L) {
            val week = monday.plusWeeks(offset).toString()
            val schedule = source.getSchedule(week)
            assertTrue(schedule.ready)
            assertEquals(7, schedule.entries.map { it.date }.distinct().size)
            for (entry in schedule.entries.filter { it.kind == "autodj" }) {
                assertEquals("MischWerk am Pult", entry.moderator)
                assertEquals("MischWerk Radio Show", entry.topic)
                automaticEntries++
            }
        }
        assertTrue(automaticEntries >= 21)
        Log.i("MischWerkSharedPreview", JSONObject()
            .put("project", "radio-mischwerk")
            .put("source", "FirebaseRadioPublicDataSource")
            .put("profiles", team.profiles?.size)
            .put("weeks", 3)
            .put("automaticEntries", automaticEntries)
            .put("assetPreview", false)
            .put("sharedChartsVisibility", chartsVisible)
            .toString())
    }
}
