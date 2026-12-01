package de.solvex.radiomischwerk

import androidx.compose.ui.test.*
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.data.relay.*
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.wishbox.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class SharedWishStatusTest {
    @get:Rule val compose = createComposeRule()
    private fun status(open: Boolean, age: Long = 0) = WishboxStatus(open, false,
        updatedAtEpochMillis = System.currentTimeMillis() - age, serverTimeEpochMillis = System.currentTimeMillis())

    @Test fun blockedPreviousWishDoesNotDelaySharedOpeningClosingExpiryOrClosedRejection() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        context.getSharedPreferences("wish_status_tracker", 0).edit().clear().commit()
        val updates = MutableStateFlow<WishboxStatus?>(null)
        val blocked = CompletableDeferred<WishStatus>()
        val api = object : WishRelayApi by FakeWishRelayApi() {
            override fun observeStatus() = updates
            override suspend fun getWishStatus(submissionId: String) = blocked.await()
        }
        val tracker = WishStatusTracker(context, api, WearWishStateSync(context))
        tracker.accepted("synthetic-status-test", "Künstlicher Musikwunsch", WishStatus(WishState.QUEUED, 2))
        tracker.start()
        try {
            updates.value = status(true)
            compose.waitUntil(2_000) { tracker.broadcastStatus.value?.wishboxOpen == true }
            updates.value = status(false)
            compose.waitUntil(2_000) { tracker.broadcastStatus.value?.wishboxOpen == false }
            updates.value = status(true, 46_000)
            compose.waitUntil(2_000) { tracker.broadcastStatus.value == null }
            updates.value = status(true, 44_800)
            compose.waitUntil(2_000) { tracker.broadcastStatus.value?.wishboxOpen == true }
            compose.waitUntil(2_000) { tracker.broadcastStatus.value == null }
            updates.value = status(true)
            compose.waitUntil(2_000) { tracker.broadcastStatus.value?.wishboxOpen == true }
            tracker.rejectClosed()
            assertNull(tracker.broadcastStatus.value)
            tracker.stop()
            assertNull(tracker.broadcastStatus.value)
            assertFalse(blocked.isCompleted)
        } finally {
            tracker.stop()
            context.getSharedPreferences("wish_status_tracker", 0).edit().clear().commit()
        }
    }
    @Test fun formConsumesTheProvidedStatusWithoutStartingAnotherStatusRequest() {
        val updates = MutableStateFlow<WishboxStatus?>(status(true))
        var reads = 0
        val api = object : WishRelayApi by FakeWishRelayApi() {
            override suspend fun getStatus(): WishboxStatus { reads++; error("Kein zweiter Abruf") }
        }
        compose.setContent { RadioMischWerkDesign { WishboxEntry(api, {}, sharedStatus = updates) } }
        compose.onNodeWithText("Wunsch senden").assertIsDisplayed()
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("Synthetischer Titel")
        compose.onNodeWithText("Wunsch senden").assertIsEnabled()
        compose.runOnIdle { updates.value = status(false) }
        compose.onNodeWithText("Wunsch senden").assertIsNotEnabled()
        compose.runOnIdle { assertEquals(0, reads) }
    }
    @Test fun leavingDuringSubmissionKeepsTheDraftAndReusesTheSameIdForRetry() {
        val visible = mutableStateOf(true)
        val updates = MutableStateFlow<WishboxStatus?>(status(true))
        val requests = mutableListOf<WishSubmission>()
        val pending = CompletableDeferred<WishReceipt>()
        val api = object : WishRelayApi by FakeWishRelayApi() {
            override suspend fun submitWish(submission: WishSubmission): WishReceipt {
                requests += submission
                if (requests.size == 1) return pending.await()
                return WishReceipt(true, "Synthetische Bestätigung", submission.submissionId, WishStatus(WishState.RECEIVED))
            }
        }
        compose.setContent {
            val saved = rememberSaveableStateHolder()
            RadioMischWerkDesign { if (visible.value) saved.SaveableStateProvider("wishbox") {
                WishboxEntry(api, {}, sharedStatus = updates)
            } }
        }
        compose.onNodeWithText("z. B. a-ha – Take On Me").performTextInput("Synthetischer Titel")
        compose.onNodeWithText("Wunsch senden").performClick()
        compose.waitUntil(2_000) { requests.size == 1 }
        compose.runOnIdle { visible.value = false }
        compose.onNodeWithText("Interpret und Titel").assertDoesNotExist()
        compose.runOnIdle { visible.value = true }
        compose.onNodeWithText("Synthetischer Titel").assertIsDisplayed()
        compose.onNodeWithText("Erneut prüfen").assertIsEnabled().performClick()
        compose.waitUntil(2_000) { requests.size == 2 }
        compose.runOnIdle { assertEquals(requests.first(), requests.last()) }
        compose.onNodeWithText("Synthetische Bestätigung").assertIsDisplayed()
    }
}
