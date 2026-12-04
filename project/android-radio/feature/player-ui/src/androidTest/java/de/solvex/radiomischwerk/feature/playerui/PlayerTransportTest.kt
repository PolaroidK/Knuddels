package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import org.junit.Assert.assertTrue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.assertContentDescriptionEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsActions
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.RadioTicker
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class PlayerTransportTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun fiveIconTargetsFitOnA320DpScreenWithoutScrolling() {
        compose.mainClock.autoAdvance = false
        val now = System.currentTimeMillis()
        compose.setContent {
            RadioMischWerkDesign {
                Box(Modifier.size(320.dp, 900.dp)) {
                    PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {},
                        broadcastStatus = WishboxStatus(false, false, updatedAtEpochMillis = now,
                            serverTimeEpochMillis = now, ticker = RadioTicker("Künstliche Programminformation")))
                }
            }
        }
        compose.mainClock.advanceTimeBy(100)
        val bar = compose.onNodeWithTag("navigation-bar").getUnclippedBoundsInRoot()
        val frame = compose.onNodeWithTag("player-content-frame").getUnclippedBoundsInRoot()
        assertTrue(frame.bottom - bar.bottom <= 12.dp)
        listOf("start" to "Start", "team" to "Das Team", "wunschbox" to "Wunschbox",
            "sendeplan" to "Sendeplan", "historie" to "Historie").forEach { (route, label) ->
            val node = compose.onNodeWithTag("navigation-$route")
            node.assertIsDisplayed().assertContentDescriptionEquals(label)
            val bounds = node.getUnclippedBoundsInRoot()
            assertTrue(bounds.left >= bar.left && bounds.right <= bar.right)
            assertTrue(bounds.right - bounds.left >= 48.dp)
        }
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        listOf("player-action-schedule", "player-action-wishbox").forEach {
            compose.onNodeWithTag(it).assertDoesNotExist()
        }
        compose.onNodeWithTag("player-volume-rail").assertDoesNotExist()
        compose.onNodeWithTag("player-volume-slider").assertDoesNotExist()
        compose.onNodeWithTag("player-ticker").assertDoesNotExist()
        val card = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
        assertTrue("Kompakte Karte: ${card.bottom - card.top}", card.bottom - card.top <= 100.dp)
        compose.onNodeWithTag("player-sleep-timer").assertIsDisplayed()
        val timer = compose.onNodeWithTag("player-sleep-timer").getUnclippedBoundsInRoot()
        val chevron = compose.onNodeWithTag("player-info-chevron", useUnmergedTree = true).getUnclippedBoundsInRoot()
        org.junit.Assert.assertEquals("Pfeil und Timer liegen auf derselben Mittelachse",
            ((timer.top + timer.bottom) / 2).value, ((chevron.top + chevron.bottom) / 2).value, .5f)
        compose.onNodeWithTag("player-track-summary").assertHasClickAction()
        listOf("Gestoppt", "Deaktiviert", "Status fehlt", "Radio MischWerk").forEach {
            compose.onNodeWithText(it).assertDoesNotExist()
        }
    }

    @Test
    fun closedMissingAndStaleWishboxLocksNavigation() {
        val now = System.currentTimeMillis()
        val status = mutableStateOf<WishboxStatus?>(null)
        var navigations = 0
        compose.setContent {
            RadioMischWerkDesign {
                PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {},
                    broadcastStatus = status.value, onNavigate = { navigations++ })
            }
        }
        val closed = WishboxStatus(false, false, updatedAtEpochMillis = now, serverTimeEpochMillis = now)
        listOf(null, closed, closed.copy(wishboxOpen = true, updatedAtEpochMillis = now - 60_000)).forEach { unavailable ->
            compose.runOnIdle { status.value = unavailable }
            compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled().performClick()
            compose.onNodeWithTag("player-action-wishbox").assertDoesNotExist()
            compose.runOnIdle { assertTrue(navigations == 0) }
        }
        compose.runOnIdle { status.value = closed.copy(wishboxOpen = true) }
        compose.onNodeWithTag("navigation-wunschbox").assertIsEnabled().performClick()
        compose.runOnIdle { assertTrue(navigations == 1) }
    }

    @Test fun compactTitleAndTimerDoNotIssueVolumeOrPlaybackCommands() {
        var commands = 0
        compose.setContent { RadioMischWerkDesign {
            PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
                track = de.solvex.radiomischwerk.model.TrackMetadata("Abendlicht", "Beispielband")),
                { commands++ })
        } }
        compose.onNodeWithTag("player-volume-slider").assertDoesNotExist()
        compose.onNodeWithContentDescription("Ton ausschalten").assertDoesNotExist()
        compose.onNodeWithTag("player-track-summary").performClick()
        compose.onNodeWithTag("player-info-title").assertTextEquals("Abendlicht")
        compose.onNodeWithTag("player-info-artist").assertTextEquals("Beispielband")
        compose.onNodeWithTag("player-info-close").performClick()
        compose.onNodeWithTag("player-info-dialog").assertDoesNotExist()
        compose.onNodeWithTag("player-sleep-timer").performClick()
        compose.onNodeWithText("Schließen").performClick()
        compose.runOnIdle { org.junit.Assert.assertEquals(0, commands) }
    }

    @Test
    fun playerShowsOnlyActiveWishesEvenWhenTheBoxHasClosed() {
        val wish = mutableStateOf<WishStatus?>(WishStatus(WishState.QUEUED, 2))
        val now = System.currentTimeMillis()
        compose.setContent {
            RadioMischWerkDesign {
                PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {},
                    broadcastStatus = WishboxStatus(false, false, updatedAtEpochMillis = now, serverTimeEpochMillis = now),
                    wishStatus = wish.value, wishText = "Synthetischer Musikwunsch")
            }
        }
        // Die Schließung der Box beendet einen bereits angenommenen Wunsch nicht.
        listOf(WishState.PENDING, WishState.RECEIVED, WishState.QUEUED, WishState.PREPARING, WishState.PLAYING).forEach { state ->
            compose.runOnIdle { wish.value = WishStatus(state, 2) }
            compose.onNodeWithTag("player-own-wish").performClick()
            compose.onNodeWithText("Synthetischer Musikwunsch").assertIsDisplayed()
            compose.onNodeWithText("Schließen").performClick()
        }
        listOf(WishState.DONE, WishState.DISCARDED).forEach { state ->
            compose.runOnIdle { wish.value = WishStatus(state) }
            compose.onNodeWithText("Synthetischer Musikwunsch").assertDoesNotExist()
        }
        compose.runOnIdle { wish.value = null }
        compose.onNodeWithText("Synthetischer Musikwunsch").assertDoesNotExist()
    }

    @Test
    fun waitingForAudioKeepsStopControlUntilPlaybackIsActuallyCancelled() {
        compose.mainClock.autoAdvance = false
        val ui = mutableStateOf(PlayerUiModel(PlayerDisplayStatus.VERBINDE, wantsPlayback = true))
        compose.setContent {
            RadioMischWerkDesign { PlayerEntry(ui.value, {}) }
        }
        val card = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
        listOf(PlayerDisplayStatus.VERBINDE, PlayerDisplayStatus.LIVE, PlayerDisplayStatus.VERBINDEN, PlayerDisplayStatus.IN_VORBEREITUNG, PlayerDisplayStatus.GETRENNT).forEach { status ->
            compose.runOnIdle { ui.value = ui.value.copy(displayStatus = status) }
            compose.mainClock.advanceTimeByFrame()
            compose.onNodeWithTag("player-transport").assertContentDescriptionEquals("Radio stoppen")
            compose.onNodeWithTag("player-connection-hint").assertDoesNotExist()
            listOf("Verbindung wird aufgebaut …", "Audio wird geladen …", "Verbindung wird wiederhergestellt …").forEach {
                compose.onNodeWithText(it).assertDoesNotExist()
            }
            val currentCard = compose.onNode(hasTestTag("player-card") or hasTestTag("player-halo")).getUnclippedBoundsInRoot()
            org.junit.Assert.assertEquals((card.bottom - card.top).value, (currentCard.bottom - currentCard.top).value, .5f)
            if (status == PlayerDisplayStatus.LIVE) compose.onNodeWithTag("player-transport-glow").assertExists()
            else compose.onNodeWithTag("player-transport-glow").assertDoesNotExist()
            if (status == PlayerDisplayStatus.VERBINDEN) {
                compose.onNodeWithText("Verbinden").assertDoesNotExist()
                compose.onNodeWithTag("player-halo").assertDoesNotExist()
            }
        }
        compose.runOnIdle { ui.value = ui.value.copy(displayStatus = PlayerDisplayStatus.GESTOPPT, wantsPlayback = false) }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("player-transport").assertContentDescriptionEquals("Radio abspielen")
        compose.onNodeWithTag("player-transport-glow").assertDoesNotExist()
        compose.onNodeWithTag("player-connection-hint").assertDoesNotExist()
        compose.runOnIdle { ui.value = ui.value.copy(displayStatus = PlayerDisplayStatus.STREAMFEHLER,
            errorCause = de.solvex.radiomischwerk.model.PlaybackErrorCause.CONNECTION_TIMEOUT) }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("player-retry").assertExists()
    }
}
