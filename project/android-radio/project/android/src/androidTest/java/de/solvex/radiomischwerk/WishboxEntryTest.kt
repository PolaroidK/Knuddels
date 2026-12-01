package de.solvex.radiomischwerk

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import de.solvex.radiomischwerk.data.relay.FakeWishRelayApi
import de.solvex.radiomischwerk.data.relay.WishRelayException
import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.wishbox.WishboxEntry
import org.junit.Rule
import org.junit.Test
import org.junit.Assert.assertEquals

class WishboxEntryTest {
    @get:Rule val compose = createComposeRule()

    @Test fun openWishboxShowsComposer() {
        show(FakeWishRelayApi())
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("z. B. a-ha – Take On Me") and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Interpret und Titel").assertIsDisplayed()
        compose.onNodeWithText("Dein Name (optional)").assertIsDisplayed()
        compose.onNodeWithText("0 / 300").assertIsDisplayed()
        compose.onNodeWithText("Wunsch senden").assertIsDisplayed()
    }

    @Test fun closedWishboxKeepsButtonVisibleAndShowsDisabledState() {
        show(FakeWishRelayApi().apply { wishboxOpen = false })
        compose.waitUntil(5_000) { compose.onAllNodesWithText("WUNSCHBOX DEAKTIVIERT").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("WUNSCHBOX DEAKTIVIERT").assertIsDisplayed()
        compose.onNodeWithText("Wunsch senden").assertIsDisplayed()
    }

    @Test fun failedWishRetainsDraftForRetry() {
        val fake = FakeWishRelayApi()
        show(fake)
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("z. B. a-ha – Take On Me") and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        fake.nextError = WishRelayException.Code.INVALID
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("a-ha – Take On Me")
        compose.onNodeWithText("Wunsch senden").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Der Wunsch konnte nicht geprüft werden.").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("a-ha – Take On Me").assertIsDisplayed()
        compose.onNodeWithText("Erneut prüfen").assertIsDisplayed()
    }

    @Test fun acceptedWishShowsReceiptAndStatus() {
        show(FakeWishRelayApi())
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("z. B. a-ha – Take On Me") and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("a-ha – Take On Me")
        compose.onNodeWithText("Wunsch senden").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Dein Musikwunsch wurde an die Moderation gesendet.").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Dein Musikwunsch wurde an die Moderation gesendet.").assertIsDisplayed()
    }

    @Test fun optionalNameIsPassedToRelayWithoutBecomingMandatory() {
        val fake = FakeWishRelayApi()
        var submitted: WishSubmission? = null
        val api = object : WishRelayApi by fake {
            override suspend fun submitWish(submission: WishSubmission): WishReceipt {
                submitted = submission
                return fake.submitWish(submission)
            }
        }
        show(api)
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("z. B. a-ha – Take On Me") and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("a-ha – Take On Me")
        compose.onNodeWithText("Dein Name (optional)").performTextInput("Öffentlicher Name")
        compose.onNodeWithText("Wunsch senden").performClick()
        compose.waitUntil(5_000) { submitted != null }
        compose.runOnIdle { assertEquals("Öffentlicher Name", submitted?.displayName) }
    }

    @Test fun firestoreReceiptStaysPendingUntilKnuddelsAcknowledgesAndFailureIsVisible() {
        val fake = FakeWishRelayApi()
        val pending = WishStatus(WishState.PENDING, deliveryDeadlineEpochMillis = System.currentTimeMillis() + 180_000)
        val api = object : WishRelayApi by fake {
            override suspend fun submitWish(submission: WishSubmission) = WishReceipt(
                true, "Dein Wunsch wird übermittelt …", submission.submissionId, pending,
            )
        }
        val current = mutableStateOf<WishStatus?>(null)
        var acceptedState: WishStatus? = null
        compose.setContent {
            RadioMischWerkDesign {
                WishboxEntry(api = api, onBack = {}, wishStatus = current.value,
                    onWishAccepted = { _, _, status -> acceptedState = status },
                    onWishStatusChanged = { _, status -> current.value = status })
            }
        }
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("z. B. a-ha – Take On Me") and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("a-ha – Take On Me")
        compose.onNodeWithText("Wunsch senden").performClick()
        compose.waitUntil(5_000) { acceptedState != null }
        compose.runOnIdle { assertEquals(pending, acceptedState) }
        compose.onNodeWithText("Beim Sender angekommen").assertDoesNotExist()
        compose.runOnIdle { current.value = WishStatus(WishState.QUEUED, 4) }
        compose.onNodeWithText("In der Wunschliste · Platz 4").performScrollTo().assertIsDisplayed()
        compose.runOnIdle { current.value = WishStatus(WishState.DISCARDED) }
        compose.onNodeWithText("Dein Wunsch konnte nicht übernommen werden oder wurde verworfen. Bitte versuche es erneut.")
            .performScrollTo().assertIsDisplayed()
    }

    private fun show(api: WishRelayApi) = compose.setContent {
        RadioMischWerkDesign { WishboxEntry(api = api, onBack = {}) }
    }
}
