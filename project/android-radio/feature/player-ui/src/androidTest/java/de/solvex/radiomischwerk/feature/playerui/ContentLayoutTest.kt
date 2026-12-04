package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.runtime.*
import androidx.compose.foundation.layout.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import kotlinx.coroutines.flow.MutableStateFlow
import java.time.LocalDate
import java.time.DayOfWeek
import java.time.ZoneId

@OptIn(ExperimentalTestApi::class)
class ContentLayoutTest {
    @get:Rule val compose = createComposeRule()
    data class Case(val name: String, val width: Int, val height: Int, val font: Float = 1f, val hint: Boolean = false, val welcome: Boolean = false, val shortText: Boolean = false)
    @Test fun completeStageFollowsCopyAndFitsAvailableSpaceAcrossTheLayoutMatrix() {
        compose.mainClock.autoAdvance = false
        val cases = listOf(Case("360-800", 360, 800), Case("412-915", 412, 915), Case("tablet", 800, 1280),
            Case("360-640", 360, 640), Case("landscape", 800, 360), Case("large-font", 360, 800, 1.8f),
            Case("player-hint", 360, 800, hint = true), Case("long-welcome", 360, 800, welcome = true),
            Case("short-copy", 412, 915, shortText = true))
        val current = mutableStateOf(cases.first())
        compose.setContent {
            val c = current.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.width.dp, c.height.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, c.font)) {
                    RadioMischWerkDesign {
                        val now = System.currentTimeMillis()
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT, showNotificationPermissionHint = c.hint,
                            volume = if (c.font > 1.4f) 1f else .5f), {},
                            windowInsets = WindowInsets(0.dp, 24.dp, 0.dp, 24.dp),
                            chartsVisible = true, broadcastStatus = WishboxStatus(false, false, updatedAtEpochMillis = now,
                                serverTimeEpochMillis = now, ticker = RadioTicker("Synthetische Programminformation")),
                            pageTexts = mapOf("start" to PublicPageContent("start", 1, "Die Mischung macht’s.",
                                if (c.shortText) "Schön, dass du da bist." else "Schön, dass du da bist. Mach’s dir bequem, entdecke unser Radio und schalte ein, wenn dir nach guter Musik ist.",
                                if (c.welcome) "Willkommen im Teststudio" else "",
                                if (c.welcome) RichContent.fromPlain("Ein langer Begrüßungstext. ".repeat(80)) else RichContent())))
                    }
                }
            }
        }
        for (c in cases) {
            android.util.Log.i("MwLayoutCase", c.name + " beginnt")
            compose.runOnIdle { current.value = c }
            compose.mainClock.advanceTimeBy(100)
            android.util.Log.i("MwLayoutCase", c.name + " Layout angewendet")
            val copy = compose.onNodeWithTag("homepage-copy").getUnclippedBoundsInRoot()
            val stage = compose.onNodeWithTag("homepage-stage").getUnclippedBoundsInRoot()
            val content = compose.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot()
            val nav = compose.onNodeWithTag("navigation-bar").getUnclippedBoundsInRoot()
            val transport = compose.onNodeWithTag("player-transport").getUnclippedBoundsInRoot()
            compose.onNodeWithTag("player-volume-slider").assertDoesNotExist()
            assertEquals("Runder Playknopf: ${c.name}", transport.width.value, transport.height.value, .5f)
            compose.onNodeWithTag("player-sleep-timer").assertIsDisplayed()
            assertTrue(c.name, stage.top >= copy.bottom + 11.dp)
            assertEquals(c.name, 1609f / 977f, stage.width / stage.height, .03f)
            if (c.shortText) {
                val hero = compose.onNodeWithTag("homepage-hero").getUnclippedBoundsInRoot()
                assertEquals("Freiraum um die Bühne ausgeglichen", (stage.top - copy.bottom - 12.dp).value,
                    (hero.bottom - stage.bottom).value, 1f)
            }
            assertTrue(c.name, nav.top >= content.bottom)
            compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
            if (c.font > 1.4f) {
                val timerText = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
                compose.onNodeWithText("Timer").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.GetTextLayoutResult) { it(timerText) }
                assertFalse("Timerbeschriftung vollständig: ${timerText.single().size}, ${timerText.single().layoutInput.constraints}, width=${timerText.single().didOverflowWidth}, height=${timerText.single().didOverflowHeight}", timerText.single().hasVisualOverflow)
            }
            if (c.name in listOf("360-800", "412-915", "tablet")) assertTrue("Ohne unnötigen Scrolllauf: ${c.name}", stage.bottom <= content.bottom + 1.dp)
            if (c.welcome) {
                // Für ScrollBy Frames freigeben; der separat geprüfte Endloslauftext darf die Testuhr nicht endlos antreiben.
                android.util.Log.i("MwLayoutCase", "Begrüßung wird gescrollt")
                compose.mainClock.advanceTimeBy(100)
                compose.mainClock.autoAdvance = true
                compose.onNodeWithText("Willkommen im Teststudio").performScrollTo().assertIsDisplayed()
                compose.mainClock.autoAdvance = false
                compose.mainClock.advanceTimeByFrame()
                android.util.Log.i("MwLayoutCase", "Begrüßung erreichbar")
            }
            if (InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true") {
                val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null), "screenshots/android-layout-${c.name}.png")
                file.parentFile!!.mkdirs()
                file.outputStream().use { check(compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
                android.util.Log.i("MwLayoutCase", c.name + " aufgenommen")
            }
        }
    }

    @Test fun scheduleFitsAShortDayAndKeepsManyLongRowsReachable() {
        val date = LocalDate.now(ZoneId.of("Europe/Berlin"))
        val monday = date.with(DayOfWeek.MONDAY).toString()
        val state = MutableStateFlow(PublicDataState(PublicSchedule(monday, true, 1, emptyList())))
        val repository = object : PublicRadioRepository {
            override val team = MutableStateFlow(PublicDataState<PublicTeam>())
            override fun schedule(monday: String) = state
            override suspend fun getSchedule(monday: String) = state.value.data!!
            override suspend fun getTeam() = error("Nicht benötigt")
            override fun setForeground(visible: Boolean) = Unit
        }
        compose.setContent { DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 800.dp))) {
            RadioMischWerkDesign { PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.SCHEDULE,
                windowInsets = WindowInsets(0.dp, 24.dp, 0.dp, 24.dp),
                pageContent = { RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, repository,
                    PublicPageContent("sendeplan", 1, "Dein Sendeplan für die ganze Woche.", "Entdecke dein Programm.")) }) }
        } }
        val onlyRow = compose.onNode(hasText("MischWerk Radio Show") and hasAnyAncestor(hasTestTag("navigation-content")))
        onlyRow.assertIsDisplayed()
        assertTrue(onlyRow.getUnclippedBoundsInRoot().bottom <= compose.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot().bottom)
        for (count in listOf(3, 12)) {
            compose.runOnIdle { state.value = PublicDataState(PublicSchedule(monday, true, 2,
                (0 until count).map { index -> PublicScheduleEntry(index + 1, date.toString(), "%02d:00".format(index),
                    "%02d:00".format(index + 1), "live", "fixed", "Testmoderation", "Sendung $index mit einem langen, vollständig lesbaren Thema") })) }
            compose.onNodeWithText("Sendung ${count - 1} mit einem langen, vollständig lesbaren Thema").performScrollTo().assertIsDisplayed()
            compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        }
    }

    @Test fun structuredProfilesUpdateWhileOpenAndDisappearWhenDeleted() {
        val formatted = RichContent(listOf(ContentBlock("paragraph", listOf(listOf(ContentRun("Grüße aus dem Studio", strong = true, em = true)))),
            ContentBlock("orderedList", listOf(listOf(ContentRun("Pop")), listOf(ContentRun("Rock"))))))
        val members = mutableStateOf(listOf(PublicTeamMember("Testprofil", id = "test", gender = "female",
            about = formatted.plain, aboutContent = formatted)))
        compose.setContent { RadioMischWerkDesign { Column(Modifier.fillMaxSize()) { RadioTeamContent(members.value) } } }
        compose.onNodeWithText("Testprofil").performClick()
        val text = compose.onNodeWithText("Grüße aus dem Studio").fetchSemanticsNode().config[SemanticsProperties.Text].single()
        assertTrue(text.spanStyles.any { it.item.fontWeight == FontWeight.Bold && it.item.fontStyle == FontStyle.Italic })
        compose.onNodeWithText("1.").assertIsDisplayed()
        compose.onNodeWithText("2.").assertIsDisplayed()
        compose.runOnIdle { members.value = members.value.map { it.copy(about = "Neuer Absatz\n\nNoch ein Absatz", aboutContent = null, gender = "male") } }
        compose.onNodeWithText("Grüße aus dem Studio").assertDoesNotExist()
        compose.onNodeWithText("Neuer Absatz").assertIsDisplayed()
        compose.onNodeWithText("Noch ein Absatz").assertIsDisplayed()
        compose.runOnIdle { members.value = emptyList() }
        compose.onNodeWithText("Noch ein Absatz").assertDoesNotExist()
        compose.onNodeWithTag("team-portrait-test").assertDoesNotExist()
    }

    @Test fun emptyEditorialParagraphsDoNotCreateBlankProfileAreas() {
        val empty = ContentBlock("paragraph", listOf(emptyList()))
        val about = RichContent(List(6) { empty } + ContentBlock("paragraph", listOf(listOf(
            ContentRun("Synthetische Vorstellung mit "), ContentRun("Formatierung", strong = true)))) + List(4) { empty })
        val music = RichContent(List(5) { empty } + ContentBlock("paragraph", listOf(listOf(ContentRun("Musik aus dem Teststudio.")))) + List(7) { empty })
        compose.setContent {
            RadioMischWerkDesign {
                RadioTeamContent(listOf(PublicTeamMember("Testprofil", id = "empty-paragraphs",
                    functions = listOf("Moderation"), about = about.plain, aboutContent = about,
                    music = music.plain, musicContent = music)))
            }
        }
        compose.onNodeWithText("Testprofil").performClick()
        val heading = compose.onNodeWithText("Über mich").getUnclippedBoundsInRoot()
        val aboutText = compose.onNodeWithText("Synthetische Vorstellung mit Formatierung").getUnclippedBoundsInRoot()
        val musicHeading = compose.onNodeWithText("Meine Musik").getUnclippedBoundsInRoot()
        val musicText = compose.onNodeWithText("Musik aus dem Teststudio.").getUnclippedBoundsInRoot()
        assertTrue("Keine Leerabsätze vor der Vorstellung", aboutText.top - heading.bottom <= 12.dp)
        assertTrue("Keine Leerabsätze nach der Vorstellung", musicHeading.top - aboutText.bottom <= 24.dp)
        assertTrue("Keine Leerabsätze vor dem Musiktext", musicText.top - musicHeading.bottom <= 12.dp)
        val text = compose.onNodeWithText("Synthetische Vorstellung mit Formatierung").fetchSemanticsNode().config[SemanticsProperties.Text].single()
        assertTrue(text.spanStyles.any { it.item.fontWeight == FontWeight.Bold })
        compose.onNodeWithText("Musik aus dem Teststudio.").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Schließen").assertIsDisplayed()
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true") {
            val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null), "screenshots/android-profile-empty-paragraphs.png")
            file.parentFile!!.mkdirs()
            file.outputStream().use { check(compose.onNodeWithTag("team-profile-dialog").captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
        }
    }

    @Test fun teamCardsShowEveryPhotoEdgeInPortraitAndLandscape() {
        val member = mutableStateOf(PublicTeamMember("Testprofil", id = "whole-photo"))
        compose.setContent { RadioMischWerkDesign { RadioTeamContent(listOf(member.value)) } }
        for ((width, height) in listOf(400 to 800, 800 to 400)) {
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = android.graphics.Canvas(bitmap)
            val paint = android.graphics.Paint()
            paint.color = android.graphics.Color.GREEN; canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
            paint.color = android.graphics.Color.RED; canvas.drawRect(0f, 0f, width.toFloat(), height * .1f, paint)
            paint.color = android.graphics.Color.BLUE; canvas.drawRect(0f, height * .9f, width.toFloat(), height.toFloat(), paint)
            paint.color = android.graphics.Color.YELLOW; canvas.drawRect(0f, 0f, width * .1f, height.toFloat(), paint)
            paint.color = android.graphics.Color.MAGENTA; canvas.drawRect(width * .9f, 0f, width.toFloat(), height.toFloat(), paint)
            val file = File(InstrumentationRegistry.getInstrumentation().targetContext.cacheDir, "team-photo-${width}x$height.png")
            file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
            try {
                compose.runOnIdle { member.value = member.value.copy(photo = file.toURI().toString()) }
                val node = compose.onNodeWithTag("team-portrait-whole-photo", useUnmergedTree = true)
                compose.waitUntil(5_000) { node.captureToImage().asAndroidBitmap().let { it.getPixel(it.width / 2, it.height / 2) == android.graphics.Color.GREEN } }
                val image = node.captureToImage().asAndroidBitmap()
                val scale = minOf(image.width.toFloat() / width, image.height.toFloat() / height)
                val drawnWidth = width * scale; val drawnHeight = height * scale
                val left = (image.width - drawnWidth) / 2; val top = (image.height - drawnHeight) / 2
                assertEquals("Oberer Bildrand bleibt sichtbar", android.graphics.Color.RED, image.getPixel(image.width / 2, (top + drawnHeight * .05f).toInt()))
                assertEquals("Unterer Bildrand bleibt sichtbar", android.graphics.Color.BLUE, image.getPixel(image.width / 2, (top + drawnHeight * .95f).toInt()))
                assertEquals("Linker Bildrand bleibt sichtbar", android.graphics.Color.YELLOW, image.getPixel((left + drawnWidth * .05f).toInt(), image.height / 2))
                assertEquals("Rechter Bildrand bleibt sichtbar", android.graphics.Color.MAGENTA, image.getPixel((left + drawnWidth * .95f).toInt(), image.height / 2))
            } finally { file.delete(); bitmap.recycle() }
        }
    }
}
