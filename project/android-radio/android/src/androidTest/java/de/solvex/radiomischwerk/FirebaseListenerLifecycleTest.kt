package de.solvex.radiomischwerk

import android.util.Base64
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.*
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import de.solvex.radiomischwerk.data.relay.FirebaseWishRelayApi
import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.SongRatingCommand
import de.solvex.radiomischwerk.model.WishSubmission
import kotlinx.coroutines.*
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.util.UUID

/** Drei getrennte Android-Prozesse gegen ein ausschließlich lokales Demo-Projekt. */
class FirebaseListenerLifecycleTest {
    @Test fun publicReadsNeedNoAccountAndActionsReuseThePersistedListener() = runBlocking {
        val args = InstrumentationRegistry.getArguments()
        val phase = args.getString("listenerLifecyclePhase")
        assumeTrue(phase in setOf("first", "restored", "removed"))
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.initializeApp(context, FirebaseOptions.Builder().setProjectId("demo-radio-mischwerk-charts")
            .setApplicationId("1:123456789:android:0000000000000000").setApiKey("AIzaSy" + "A".repeat(33)).build(), "listener-lifecycle-emulator")
        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory {
            AppCheckProvider {
                val expiry = System.currentTimeMillis() + 3_600_000
                fun encode(text: String) = Base64.encodeToString(text.toByteArray(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
                val token = encode("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "." + encode(JSONObject()
                    .put("sub", "listener-emulator").put("app_id", "listener-emulator").put("iat", System.currentTimeMillis() / 1000)
                    .put("exp", expiry / 1000).toString()) + "."
                Tasks.forResult(object : AppCheckToken() {
                    override fun getToken() = token
                    override fun getExpireTimeMillis() = expiry
                })
            }
        }
        val session = FirebaseRadioSession(app, "10.0.2.2", 19209)
        val auth = FirebaseAuth.getInstance(app)
        FirebaseFirestore.getInstance(app).useEmulator("10.0.2.2", 18209)
        val source = FirebaseRadioPublicDataSource(app, "europe-west3", "10.0.2.2", 15201)
        val ratings = FirebaseSongRatingsApi(app, "europe-west3", functionsEmulatorHost = "10.0.2.2",
            functionsEmulatorPort = 15201, authenticate = session::ensureAuthenticated)
        val wishes = FirebaseWishRelayApi(app, "europe-west3", authenticate = session::ensureAuthenticated)
        val identity = File(context.filesDir, "listener-lifecycle-identity.txt")
        withTimeout(60_000) {
            if (phase == "first") {
                assertNull(auth.currentUser)
                repeat(2) {
                    source.getPageContent("start")
                    source.getTeam()
                    ratings.getVisibility()
                    ratings.getRecent()
                    wishes.getStatus()
                }
                assertNull("Öffentliche Abrufe dürfen kein Gastkonto erzeugen", auth.currentUser)
                val recent = ratings.getRecent()
                coroutineScope { List(5) { async { session.ensureAuthenticated() } }.awaitAll() }
                val uid = checkNotNull(auth.currentUser).uid
                ratings.submit(SongRatingCommand(UUID.randomUUID().toString(), recent.month, recent.songs.first().id, 4))
                assertEquals(4, ratings.getRecent().songs.first().stars)
                assertTrue(wishes.submitWish(WishSubmission(UUID.randomUUID().toString(), "Beispielband - Emulatorwunsch", "Testhörer")).accepted)
                assertEquals("Wunsch und Bewertung teilen dieselbe Kennung", uid, auth.currentUser?.uid)
                identity.writeText(uid)
            } else if (phase == "restored") {
                assertEquals("Firebase stellt die gespeicherte Sitzung nach Prozessneustart wieder her", identity.readText(), auth.currentUser?.uid)
                session.ensureAuthenticated()
                assertEquals(identity.readText(), auth.currentUser?.uid)
                assertEquals(4, ratings.getRecent().songs.first().stars)
            } else {
                val old = identity.readText()
                session.ensureAuthenticated()
                assertNotNull(auth.currentUser)
                assertNotEquals("Eine serverseitig entfernte Gastkennung ist vor der nächsten Aktion zu ersetzen", old, auth.currentUser?.uid)
            }
        }
    }
}
