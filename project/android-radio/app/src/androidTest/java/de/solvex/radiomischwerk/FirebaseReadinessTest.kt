package de.solvex.radiomischwerk

import android.provider.Settings
import android.util.Log
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import de.solvex.radiomischwerk.data.relay.FirebaseWishRelayApi
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.wishbox.WishboxEntry
import de.solvex.radiomischwerk.model.WishboxFreshness
import java.util.concurrent.TimeUnit
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

/** Nur ausdrücklich gestartete, lesende Live-Abnahme; ohne Argument kein produktiver Zugriff. */
class FirebaseReadinessTest {
    @get:Rule val compose = createComposeRule()

    @Before fun requireExplicitOptIn() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("firebaseReadiness") == "true")
    }

    @Test fun authenticatedServerReadAndStaleWishboxAreReady() {
        assertTrue(BuildConfig.FIREBASE_CONFIGURED)
        assertTrue(BuildConfig.WISH_RELAY_USE_FIREBASE_IN_DEBUG)
        assertEquals("", BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST)
        assertEquals("", BuildConfig.FIREBASE_AUTH_EMULATOR_HOST)
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals(1, Settings.Global.getInt(context.contentResolver, Settings.Global.AUTO_TIME, 0))
        val app = FirebaseApp.getApps(context).firstOrNull() ?: FirebaseApp.initializeApp(context)!!
        assertEquals("radio-mischwerk", app.options.projectId)
        FirebaseAppCheckSetup.install(app)
        val auth = FirebaseAuth.getInstance(app)
        if (auth.currentUser == null) Tasks.await(auth.signInAnonymously(), 20, TimeUnit.SECONDS)
        assertNotNull(auth.currentUser)
        val snapshot = Tasks.await(FirebaseFirestore.getInstance(app).document("station/current").get(Source.SERVER), 20, TimeUnit.SECONDS)
        assertTrue(snapshot.exists())
        assertFalse(snapshot.metadata.isFromCache)
        val updatedAt = snapshot.getTimestamp("updatedAt")!!.toDate().time
        // Diese Bereitschaftsprüfung erfolgt vor dem gemeinsam gestarteten Heartbeat.
        assertFalse(WishboxFreshness.isFresh(updatedAt, System.currentTimeMillis()))
        val api = FirebaseWishRelayApi(app, BuildConfig.FIREBASE_FUNCTIONS_REGION)
        compose.setContent { RadioMischWerkDesign { WishboxEntry(api = api, onBack = {}) } }
        compose.waitUntil(20_000) {
            compose.onAllNodesWithText("Die Wunschbox ist vorübergehend nicht erreichbar.").fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("Wunsch senden").assertIsNotEnabled()
        Log.i("MischWerkReadiness", JSONObject()
            .put("project", "radio-mischwerk")
            .put("api", "FirebaseWishRelayApi")
            .put("anonymousAuthReady", true)
            .put("serverReadReady", true)
            .put("fromCache", false)
            .put("updatedAt", updatedAt)
            .put("staleStateClosed", true)
            .put("automaticTime", true)
            .toString())
    }
}
