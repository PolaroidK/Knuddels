package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.File
import java.time.LocalDate
import java.time.DayOfWeek
import java.time.ZoneId
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class DesignPolishTest {
    @get:Rule val compose = createComposeRule()
    private fun capture(name: String, dialog: Boolean = false) {
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") != "true") return
        val target = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null), "screenshots/android-polish-$name.png")
        target.parentFile!!.mkdirs()
        val node = if (dialog) compose.onNode(isDialog()) else compose.onRoot()
        target.outputStream().use { check(node.captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
    }
    @Test fun timerChoicesCloseCancelAndFadeRetainTheirDistinctMeaning() {
        val timer = mutableStateOf<SleepTimerState?>(null)
        val calls = mutableListOf<Pair<Int?, Boolean>>()
        compose.setContent { RadioMischWerkDesign { Box(Modifier.width(80.dp)) {
            SleepTimerControl(timer.value) { minutes, fade ->
                calls += minutes to fade
                timer.value = minutes?.let { SleepTimer.state(SleepTimer.start(it, 1000, 1, fade), 1000) }
            }
        } } }
        compose.onNodeWithTag("player-sleep-timer").assertHeightIsEqualTo(48.dp).performClick()
        capture("timer-off", true)
        compose.onNodeWithText("Schließen").performClick()
        assertTrue(calls.isEmpty())
        for (minutes in listOf(15, 30, 60)) {
            compose.onNodeWithTag("player-sleep-timer").performClick()
            compose.onNodeWithTag("sleep-timer-fade").performScrollTo().performClick()
            compose.onNodeWithTag("sleep-timer-$minutes").performScrollTo().performClick()
            assertEquals(minutes, calls.last().first)
            assertEquals(if (minutes == 30) false else true, calls.last().second)
            compose.onNodeWithTag("player-sleep-timer").performClick()
            compose.onNodeWithTag("sleep-timer-$minutes").assertIsSelected()
            compose.onNodeWithTag("sleep-timer-remaining").assertTextContains("$minutes:00", substring = true)
            val count = calls.size
            capture("timer-$minutes", true)
            compose.onNodeWithText("Schließen").performClick()
            assertEquals(count, calls.size)
            compose.onNodeWithTag("player-sleep-timer").performClick()
            compose.onNodeWithTag("sleep-timer-$minutes").performScrollTo().performClick()
            assertEquals("Unveränderte Auswahl darf den Timer nicht neu starten", count, calls.size)
        }
        compose.onNodeWithTag("player-sleep-timer").performClick()
        compose.onNodeWithTag("sleep-timer-cancel").performScrollTo().performClick()
        assertNull(timer.value)
        assertNull(calls.last().first)
    }
    @Test fun timerDialogAndLongDetailsRemainReachableInTheCurrentDeviceConfiguration() {
        val args = InstrumentationRegistry.getArguments()
        val name = args.getString("designDeviceCase") ?: "normal"
        compose.mainClock.autoAdvance = false
        val profile = mutableStateOf(false)
        val ui = PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
            track = TrackMetadata("Ein sehr langer synthetischer Titel mit vollständigen Informationen ".repeat(3), "Testinterpret ".repeat(5)),
            sleepTimer = SleepTimer.state(SleepTimer.start(30, 0, 1, true), 1000))
        compose.setContent { RadioMischWerkDesign {
            if (profile.value) RadioTeamContent(listOf(PublicTeamMember("Testprofil", id = "test", functions = listOf("Moderation", "Redaktion"),
                about = "Erster vollständiger Absatz.\n\n" + "Weitere Informationen aus dem Teststudio. ".repeat(30) + "\n\nLetzter vollständiger Absatz.")))
            else {
                val now = System.currentTimeMillis()
                PlayerEntry(ui, {}, windowInsets = WindowInsets(0.dp),
                    broadcastStatus = WishboxStatus(false,false,updatedAtEpochMillis=now,serverTimeEpochMillis=now,
                        ticker=RadioTicker("Vollständige synthetische Programminformation")))
            }
        } }
        compose.mainClock.advanceTimeBy(100)
        compose.mainClock.advanceTimeBy(100)
        compose.mainClock.autoAdvance = true
        for (tag in listOf("player-now-playing")) {
            val values = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
            compose.onNodeWithTag(tag,useUnmergedTree=true).performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(values) }
            assertFalse("Beschriftung in tatsächlicher Gerätekonfiguration vollständig: $name/$tag; ${values.single()}", values.single().hasVisualOverflow)
        }
        if (name == "large-font" || name == "small-large-font") {
            assertTrue("Die Android-Systemeinstellung muss tatsächlich vergrößert sein",
                InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale >= 1.7f)
            capture("player-$name")
        }
        val layouts = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
        compose.onNodeWithText("29:59").performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
        assertFalse("Die Restzeit darf nicht abgeschnitten werden", layouts.single().hasVisualOverflow)
        compose.onNodeWithTag("player-sleep-timer").assertIsDisplayed().performClick()
        compose.onNodeWithText("Schließen").assertIsDisplayed()
        compose.onNodeWithTag("sleep-timer-60").performScrollTo().assertIsDisplayed()
        capture("timer-$name", true)
        compose.onNodeWithTag("sleep-timer-cancel").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Schließen").performClick()
        compose.onNodeWithTag("player-track-summary").assertHasClickAction().performClick()
        compose.onNodeWithTag("player-info-title").assertTextEquals("${ui.track!!.title}")
        compose.onNodeWithTag("player-info-artist").performScrollTo().assertTextEquals("${ui.track!!.artist}")
        compose.onNodeWithTag("player-info-topic").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("player-info-stream").assertDoesNotExist()
        capture("info-$name", true)
        compose.onNodeWithTag("player-info-close").assertIsDisplayed().performClick()
        compose.onNode(isDialog()).assertDoesNotExist()
        compose.runOnIdle { profile.value = true }
        compose.onNodeWithText("Testprofil").performClick()
        compose.onNodeWithText("Letzter vollständiger Absatz.").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Schließen").assertIsDisplayed()
        capture("profile-$name", true)
        compose.onNodeWithText("Schließen").performClick()
    }
    @Test fun scheduleShowsMinutePrecisionAndReadableRowsWithoutLosingCentralText() {
        val date = LocalDate.now(ZoneId.of("Europe/Berlin"))
        val monday = date.with(DayOfWeek.MONDAY).toString()
        val schedule = PublicSchedule(monday,true,1,listOf(PublicScheduleEntry(1,date.toString(),"00:00","23:59","live","fixed","Lange Testmoderation","Ein vollständiger Sendungsname")))
        val repository = object : PublicRadioRepository {
            override val team = MutableStateFlow(PublicDataState<PublicTeam>())
            override fun schedule(monday: String) = MutableStateFlow(PublicDataState(schedule))
            override suspend fun getSchedule(monday: String) = schedule
            override suspend fun getTeam() = error("Nicht benötigt")
            override fun setForeground(visible: Boolean) = Unit
        }
        val large = mutableStateOf(false)
        val content = PublicPageContent("sendeplan",1,"Zentral gepflegte Überschrift","Erster Absatz.\n\nZweiter Absatz bleibt vollständig.")
        compose.setContent { DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(360.dp,800.dp))) {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,if(large.value) 1.8f else 1f)) {
                RadioMischWerkDesign { PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT),{},currentPage=de.solvex.radiomischwerk.model.RadioPage.SCHEDULE,windowInsets=WindowInsets(0.dp),
                    pageContent={ RadioNavigationPageContent(RadioNavigationPage.SCHEDULE,repository,content) }) }
            }
        } }
        for (font in listOf(false,true)) {
            compose.runOnIdle { large.value = font }
            compose.onNodeWithText(content.heading).performScrollTo().assertIsDisplayed()
            val player = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
            val heading = compose.onNodeWithText(content.heading).getUnclippedBoundsInRoot()
            assertTrue("Abstand ab Player", heading.top >= player.bottom + 39.dp)
            compose.onNodeWithText(content.intro).assertExists()
            val time = compose.onNodeWithText("00:00 – 23:59 Uhr")
            time.performScrollTo().assertIsDisplayed()
            val results = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
            time.performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(results) }
            assertFalse("Vollständige Zeitwerte",results.single().hasVisualOverflow)
            capture(if(font) "schedule-large-font" else "schedule")
            compose.onNodeWithText("Ein vollständiger Sendungsname").performScrollTo().assertIsDisplayed()
            compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        }
    }
}
