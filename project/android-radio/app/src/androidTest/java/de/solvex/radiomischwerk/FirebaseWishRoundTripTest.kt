package de.solvex.radiomischwerk

import android.util.Base64
import android.util.Log
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.google.firebase.FirebaseApp
import de.solvex.radiomischwerk.data.relay.FirebaseWishRelayApi
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.wishbox.WearWishStateSync
import de.solvex.radiomischwerk.feature.wishbox.WishStatusTracker
import de.solvex.radiomischwerk.feature.wishbox.WishboxEntry
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishSubmission
import java.io.File
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

/** Ein autorisierter echter Wunsch; ohne ausdrückliche Parameter kein produktiver Zugriff. */
class FirebaseWishRoundTripTest {
    @get:Rule val compose = createComposeRule()

    @Test fun authorizedWishReachesNativeKnuddelsQueue() {
        val arguments = InstrumentationRegistry.getArguments()
        assumeTrue(arguments.getString("firebaseWishRoundTrip") == "true")
        val id = arguments.getString("firebaseWishSubmissionId") ?: error("Einreichungs-ID fehlt")
        require(Regex("[a-zA-Z0-9_-]{1,80}").matches(id))
        val encoded = arguments.getString("firebaseWishTextBase64") ?: error("Autorisierter Wunsch fehlt")
        val text = String(Base64.decode(encoded, Base64.NO_WRAP), Charsets.UTF_8)
        require(text.isNotBlank() && text.length <= 300)
        assertTrue(BuildConfig.FIREBASE_CONFIGURED && BuildConfig.WISH_RELAY_USE_FIREBASE_IN_DEBUG)
        assertTrue(BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST.isEmpty())
        assertTrue(BuildConfig.FIREBASE_AUTH_EMULATOR_HOST.isEmpty())
        assertTrue(BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST.isEmpty())
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.getApps(context).firstOrNull() ?: FirebaseApp.initializeApp(context)!!
        check(app.options.projectId == "radio-mischwerk")
        FirebaseAppCheckSetup.install(app)
        val api = FirebaseWishRelayApi(app, BuildConfig.FIREBASE_FUNCTIONS_REGION)
        val station = runBlocking { api.getStatus() }
        assertTrue("Die echte Knuddels-Wunschbox muss geöffnet sein", station.wishboxOpen)

        val file = File(context.filesDir, "firebase-live-wish-proof.json")
        val observations = JSONArray()
        val proof = JSONObject().put("submissionId", id).put("startedAtEpochMillis", System.currentTimeMillis())
            .put("project", "radio-mischwerk").put("observations", observations)
            .put("actualFirebaseApi", true).put("submitted", false)
        fun save() { file.writeText(proof.toString(), Charsets.UTF_8) }
        save()
        // Eine stabile, vor dem Start festgelegte ID schützt auch bei Antwortverlust vor Doppeleinreichung.
        val receipt = runBlocking { api.submitWish(WishSubmission(id, text, null)) }
        assertTrue(receipt.accepted)
        proof.put("submitted", true).put("initialState", receipt.status.state.name)
            .put("deliveryDeadlineAtEpochMillis", receipt.status.deliveryDeadlineEpochMillis)
        save()
        Log.i("MischWerkLiveWish", JSONObject().put("submissionId", id).put("submitted", true)
            .put("initialState", receipt.status.state.name).toString())

        val tracker = WishStatusTracker(context, api, WearWishStateSync(context))
        tracker.accepted(id, text, receipt.status)
        tracker.start()
        compose.setContent {
            RadioMischWerkDesign {
                WishboxEntry(api = api, onBack = {}, wishStatus = tracker.status.collectAsState().value)
            }
        }
        try {
            var previous = ""
            compose.waitUntil(120_000) {
                val status = tracker.status.value
                val marker = "${status?.state}:${status?.position}"
                if (marker != previous && status != null) {
                    observations.put(JSONObject().put("atEpochMillis", System.currentTimeMillis())
                        .put("state", status.state.name).put("position", status.position ?: JSONObject.NULL))
                    previous = marker
                    save()
                }
                status != null && status.state != WishState.PENDING
            }
            val status = requireNotNull(tracker.status.value)
            proof.put("acknowledged", status.state != WishState.DISCARDED)
                .put("state", status.state.name).put("position", status.position ?: JSONObject.NULL)
                .put("finishedAtEpochMillis", System.currentTimeMillis())
            save()
            Log.i("MischWerkLiveWish", proof.toString())
            assertTrue("Knuddels hat den Wunsch verworfen", status.state != WishState.DISCARDED)
        } finally {
            tracker.stop()
        }
    }
}
