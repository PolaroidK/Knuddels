package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.onRoot
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.espresso.Espresso
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.PublicDataState
import de.solvex.radiomischwerk.model.PublicRadioRepository
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicScheduleEntry
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicTeamMember
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.TrackMetadata
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Rule
import org.junit.Test

class PublicRadioPageCacheTest {
    @get:Rule val compose = createComposeRule()
    private class CachedData : PublicRadioRepository {
        val pending = CompletableDeferred<Unit>()
        override val team = MutableStateFlow(PublicDataState(
            data = PublicTeam(true, 1, listOf(PublicTeamMember("Vorgeladene Moderation"))),
            isLoading = true, fromCache = true,
        ))
        private val today = LocalDate.now(ZoneId.of("Europe/Berlin"))
        private val weeks = (-1L..1L).associate { offset ->
            val day = today.plusWeeks(offset)
            val monday = day.with(DayOfWeek.MONDAY).toString()
            monday to MutableStateFlow(PublicDataState(data = PublicSchedule(monday, true, 1,
                listOf(PublicScheduleEntry(1, day.toString(), "10:00", "12:00", "live", "fixed",
                    "Beispielmoderation", "Vorgeladene Sendung ${offset + 2}"))), isLoading = true, fromCache = true))
        }
        override fun schedule(monday: String) = weeks.getValue(monday)
        override suspend fun getSchedule(monday: String): PublicSchedule { pending.await(); return schedule(monday).value.data!! }
        override suspend fun getTeam(): PublicTeam { pending.await(); return team.value.data!! }
        override fun setForeground(visible: Boolean) = Unit
    }

    @Test fun teamRemainsVisibleWhileNetworkWaitsAndWhenRefreshFails() {
        val data = CachedData()
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { RadioNavigationPageContent(RadioNavigationPage.TEAM, data) }
        } }
        compose.onNodeWithText("Vorgeladene Moderation").assertIsDisplayed()
        compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
        compose.runOnIdle { data.team.value = data.team.value.copy(isLoading = false, refreshFailed = true) }
        compose.onNodeWithText("Vorgeladene Moderation").assertIsDisplayed()
        compose.onNodeWithText("Aktualisierung gerade nicht möglich. Der zuletzt geladene Stand bleibt sichtbar.").assertIsDisplayed()
        capture("android-team-cached-error.png")
        compose.runOnIdle { data.team.value = PublicDataState(data = PublicTeam(true, 2, emptyList())) }
        compose.onNodeWithText("Vorgeladene Moderation").assertDoesNotExist()
        compose.onNodeWithText("Das Team stellt sich bald vor.").assertIsDisplayed()
    }

    @Test fun dayArrowsReachAllThreeCachedWeeksWithoutWaitingForTheirNetworkCalls() {
        val data = CachedData()
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, data) }
        } }
        compose.onNodeWithText("Vorgeladene Sendung 2").assertIsDisplayed()
        compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
        listOf("Aktuelle Woche", "Vergangene Woche", "Künftige Woche").forEach {
            compose.onNodeWithText(it).assertDoesNotExist()
            compose.onNodeWithContentDescription(it).assertDoesNotExist()
        }
        val previous = compose.onNodeWithContentDescription("Vorheriger Tag")
        val next = compose.onNodeWithContentDescription("Nächster Tag")
        val today = LocalDate.now(ZoneId.of("Europe/Berlin"))
        val firstDay = today.with(DayOfWeek.MONDAY).minusWeeks(1)
        val formatter = DateTimeFormatter.ofPattern("EEEE, dd.MM.uuuu", Locale.GERMAN)
        var selectedDay = today
        while (selectedDay > firstDay) {
            previous.assertIsEnabled().performClick()
            selectedDay = selectedDay.minusDays(1)
            compose.onNodeWithText(selectedDay.format(formatter)).assertIsDisplayed()
        }
        previous.assertIsNotEnabled()
        repeat(20) {
            next.assertIsEnabled().performClick()
            selectedDay = selectedDay.plusDays(1)
            compose.onNodeWithText(selectedDay.format(formatter)).assertIsDisplayed()
            compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
            if (selectedDay.dayOfWeek == today.dayOfWeek) {
                val week = java.time.temporal.ChronoUnit.WEEKS.between(firstDay, selectedDay.with(DayOfWeek.MONDAY)) + 1
                compose.onNodeWithText("Vorgeladene Sendung $week").assertIsDisplayed()
            }
        }
        next.assertIsNotEnabled()
        while (selectedDay > today.plusWeeks(1)) {
            previous.assertIsEnabled().performClick()
            selectedDay = selectedDay.minusDays(1)
        }
        compose.onNodeWithText("Vorgeladene Sendung 3").assertIsDisplayed()
        compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
        capture("android-schedule-cached.png")
    }

    @Test fun publicProfilesReplaceLegacyNicksAndOpenACompleteScrollableProfile() {
        val data = CachedData()
        val member = PublicTeamMember("Mitglied 1", "preview-member-1", listOf("Inhaber", "Moderator"),
            "male", "Hier steht eure persönliche Vorstellung: Wer ihr seid und was euch am Radio begeistert.",
            "Eure Lieblingsgenres und musikalischen Entdeckungen.")
        data.team.value = PublicDataState(data = PublicTeam(true, 1,
            listOf(member, PublicTeamMember("Mitglied 2", "preview-member-2", listOf("Moderator", "Redakteur"), "female")), 2))
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { RadioNavigationPageContent(RadioNavigationPage.TEAM, data) }
        } }
        compose.onNodeWithText("Alter Nick").assertDoesNotExist()
        compose.onNodeWithText("Mitglied 2").assertIsDisplayed()
        compose.onNodeWithText("Mitglied 1").performClick()
        compose.onNodeWithText("Über mich").assertIsDisplayed()
        compose.onNodeWithText(member.music).performScrollTo().assertIsDisplayed()
        capture("android-team-profile.png")
        Espresso.pressBack()
        compose.onNodeWithText("Schließen").assertDoesNotExist()
        compose.onNodeWithText("Mitglied 1").assertIsDisplayed()
        compose.runOnIdle { data.team.value = PublicDataState(data = PublicTeam(true, 2, emptyList(), 3)) }
        compose.onNodeWithText("Mitglied 1").assertDoesNotExist()
    }

    @Test fun scheduleClipsOvernightEntriesAndRespectsTheServerOpenEndBoundary() {
        val today = LocalDate.now(ZoneId.of("Europe/Berlin"))
        val monday = today.with(DayOfWeek.MONDAY).toString()
        val projection = PublicSchedule(monday, true, 1, listOf(
            PublicScheduleEntry("overnight", today.minusDays(1).toString(), "22:00", "02:00", "live", "fixed", "Nachtmoderation", "Über Mitternacht"),
            PublicScheduleEntry("open-end", today.toString(), "02:00", "", "live", "openEnd", "Frühmoderation", "Offenes Ende", today.toEpochDay() * 1440 + 240)))
        val data = object : PublicRadioRepository {
            override fun setForeground(visible: Boolean) = Unit
            override val team = MutableStateFlow(PublicDataState<PublicTeam>())
            val schedule = MutableStateFlow(PublicDataState(data = projection))
            override fun schedule(monday: String) = schedule
            override suspend fun getSchedule(monday: String) = projection
            override suspend fun getTeam() = error("Kein Teamabruf erforderlich")
        }
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, data) }
        } }
        listOf("00:00 – 02:00 Uhr", "02:00 – 04:00 Uhr", "04:00 – 00:00 Uhr").forEach {
            compose.onNodeWithText(it).assertIsDisplayed()
        }
    }

    @Test fun christmasStylesTheOpenScheduleAndKeepsTheSelectedDayAcrossSwitches() {
        val data = CachedData()
        val christmas = mutableStateOf(false)
        val ui = PlayerUiModel(PlayerDisplayStatus.LIVE, wantsPlayback = true, track = TrackMetadata("Abendlicht", "Beispielband"))
        val variant = InstrumentationRegistry.getArguments().getString("christmasWidth") ?: "narrow"
        compose.setContent {
            val pages = rememberSaveableStateHolder()
            RadioMischWerkDesign(christmas = christmas.value) {
                PlayerEntry(ui, {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.SCHEDULE, christmas = christmas.value,
                    pageContent = {
                        pages.SaveableStateProvider("sendeplan") {
                            RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, data)
                        }
                    })
            }
        }
        val next = compose.onNodeWithContentDescription("Nächster Tag")
        val schedule = compose.onNodeWithTag("navigation-sendeplan")
        val snow = compose.onNodeWithTag("christmas-page-snow")
        schedule.assertIsSelected()
        compose.onNodeWithText("Vorgeladene Sendung 2").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Dein Sendeplan für die ganze Woche.").performScrollTo()
        snow.assertDoesNotExist()

        compose.runOnIdle { christmas.value = true }
        schedule.assertIsSelected()
        compose.onNodeWithTag("christmas-player").assertIsDisplayed()
        compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
        capture("android-weihnachten-sendeplan-$variant.png")
        snow.performScrollTo().assertIsDisplayed()
        capture("android-weihnachten-seitenabschluss-$variant.png")
        next.performScrollTo().performClick()
        val nextDay = LocalDate.now(ZoneId.of("Europe/Berlin")).plusDays(1)
            .format(DateTimeFormatter.ofPattern("EEEE, dd.MM.uuuu", Locale.GERMAN))
        compose.onNodeWithText(nextDay).performScrollTo().assertIsDisplayed()

        compose.runOnIdle { christmas.value = false }
        schedule.assertIsSelected()
        snow.assertDoesNotExist()
        compose.onNodeWithText(nextDay).performScrollTo().assertIsDisplayed()
        compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
        capture("android-standard-sendeplan-$variant.png")
    }

    private fun capture(name: String) {
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") != "true") return
        val context = InstrumentationRegistry.getInstrumentation().context
        val file = File(context.getExternalFilesDir(null), "screenshots/$name")
        file.parentFile!!.mkdirs()
        val bitmap = if (name == "android-team-profile.png") {
            // Ein Dialog besitzt ein separates Android-Fenster; beide Compose-Wurzeln gemeinsam aufnehmen.
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            android.os.SystemClock.sleep(500)
            requireNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot())
        } else compose.onRoot().captureToImage().asAndroidBitmap()
        file.outputStream().use {
            check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
        }
    }
}
