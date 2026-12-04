package de.solvex.radiomischwerk

import android.util.Base64
import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.graphics.toPixelMap
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.*
import com.google.firebase.firestore.FirebaseFirestore
import de.solvex.radiomischwerk.data.relay.FirebaseWishRelayApi
import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.playerui.*
import de.solvex.radiomischwerk.feature.wishbox.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.*
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import java.io.File
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

/** Ausschließlich das feste Demo-Projekt und lokale Emulatorports; keine produktiven Schreibzugriffe. */
class FirebaseContentRoundTripTest {
    @get:Rule val compose = createComposeRule()
    @Test fun confirmedEditorialWritesReachTheAlreadyOpenNativePagesAndSharedWishGate() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("androidContentEmulator") == "true")
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.initializeApp(context, FirebaseOptions.Builder().setProjectId("demo-radio-mischwerk-team")
            .setApplicationId("1:123456789:android:0000000000000000").setApiKey("AIzaSy" + "A".repeat(33)).build(), "android-content-emulator")
        val firestore = FirebaseFirestore.getInstance(app).apply { useEmulator("10.0.2.2", 18219) }
        // Der unsignierte App-Check-Token wird ausschließlich vom lokalen Functions-Emulator akzeptiert.
        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory {
            AppCheckProvider {
                val expiry = System.currentTimeMillis() + 3_600_000
                fun encode(text: String) = Base64.encodeToString(text.toByteArray(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
                val token = encode("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "." +
                    encode(JSONObject().put("sub", "android-content-emulator").put("app_id", "android-content-emulator")
                        .put("iat", System.currentTimeMillis() / 1000).put("exp", expiry / 1000).toString()) + "."
                Tasks.forResult(object : AppCheckToken() {
                    override fun getToken() = token
                    override fun getExpireTimeMillis() = expiry
                })
            }
        }
        val session = FirebaseRadioSession(app, "10.0.2.2", 19219)
        runBlocking { withTimeout(10_000) { session.ensureAuthenticated() } }
        val source = FirebaseRadioPublicDataSource(app, "europe-west3", "10.0.2.2", 15219, session::ensureAuthenticated,
            storageEmulatorOrigin = "http://10.0.2.2:19299")
        runBlocking { source.getPageContent("start") }
        val repo = CachedPublicRadioRepository(source)
        val wishApi = FirebaseWishRelayApi(app, "europe-west3", authenticate = session::ensureAuthenticated)
        val tracker = WishStatusTracker(context, wishApi, WearWishStateSync(context))
        val route = mutableStateOf("start")
        val mailbox = File(context.getExternalFilesDir(null), "android-content-roundtrip.json")
        fun mark(phase: String, page: String = "", imageMillis: Long? = null) { mailbox.writeText(JSONObject().put("phase", phase)
            .put("pageId", page).put("nativeSourceToVisibleImageMillis", imageMillis ?: JSONObject.NULL).toString()) }
        fun published(page: String) = runCatching { JSONObject(mailbox.readText()).let { it.optString("phase") == "published" && it.optString("pageId") == page } }.getOrDefault(false)
        fun observed(page: String, imageMillis: Long? = null) {
            mark("observed", page, imageMillis)
            compose.waitUntil(10_000) { runCatching { JSONObject(mailbox.readText()).let {
                it.optString("phase") == "continue" && it.optString("pageId") == page
            } }.getOrDefault(false) }
        }
        repo.setForeground(true)
        tracker.start()
        compose.setContent { RadioMischWerkDesign {
            val pages by repo.pages.collectAsState()
            val station by tracker.broadcastStatus.collectAsState()
            PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.fromKey(route.value) ?: de.solvex.radiomischwerk.model.RadioPage.START,
                broadcastStatus = station, pageTexts = pages, chartsVisible = true, pageContent = {
                    when (route.value) {
                        "team" -> RadioNavigationPageContent(RadioNavigationPage.TEAM, repo, pages["team"])
                        "sendeplan" -> RadioNavigationPageContent(RadioNavigationPage.SCHEDULE, repo, pages["sendeplan"])
                        "wunschbox" -> WishboxEntry(wishApi, {}, embedded = true, sharedStatus = tracker.broadcastStatus,
                            onStatusRejected = tracker::rejectClosed, pageText = pages["wunschbox"])
                        "hoerercharts" -> SongRatingsPage(SongRatingsState(), { _, _ -> }, {}, {}, pages["hoerercharts"])
                    }
                })
        } }
        try {
            compose.waitUntil(30_000) { repo.pages.value.size == 6 && tracker.broadcastStatus.value?.wishboxOpen == true }
            for (id in PUBLIC_PAGE_IDS) {
                compose.runOnIdle { route.value = id }
                mark("ready", id)
                compose.waitUntil(30_000) { published(id) }
                compose.waitUntil(5_000) { compose.onAllNodesWithText("Android · $id").fetchSemanticsNodes().isNotEmpty() }
                compose.onNodeWithText("Android · $id").assertIsDisplayed()
                assertEquals("Absatz eins.\n\nAbsatz zwei.", repo.pages.value.getValue(id).intro)
                observed(id)
            }
            mark("ready", "closed")
            compose.waitUntil(30_000) { published("closed") }
            compose.waitUntil(5_000) { tracker.broadcastStatus.value?.wishboxOpen == false }
            compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled()
            observed("closed")
            mark("ready", "team-profile")
            compose.waitUntil(30_000) { published("team-profile") }
            compose.waitUntil(5_000) { repo.team.value.data?.profiles?.singleOrNull()?.aboutContent?.plain == "Formatierte Vorstellung\nMusik" }
            compose.runOnIdle { route.value = "team" }
            compose.onNodeWithText("Emulatorprofil").performClick()
            compose.onNodeWithText("Formatierte Vorstellung").assertIsDisplayed()
            observed("team-profile")
            for (photo in listOf("photo-red", "photo-blue", "photo-remove")) {
                val previous = repo.team.value.data!!.profiles.single().photo
                mark("ready", photo)
                compose.waitUntil(30_000) { published(photo) }
                compose.waitUntil(5_000) { repo.team.value.data?.profiles?.singleOrNull()?.photo?.let { it != previous } == true }
                val started = System.nanoTime()
                compose.waitUntil(15_000) {
                    val image = compose.onNode(hasTestTag("team-portrait-native-test-profile") and
                        hasAnyAncestor(hasTestTag("team-profile-dialog")), useUnmergedTree = true).captureToImage()
                    val pixel = image.toPixelMap()[image.width / 2, image.height / 2]
                    when (photo) {
                        "photo-red" -> pixel.red > .75f && pixel.blue < .25f && pixel.green < .25f
                        "photo-blue" -> pixel.blue > .75f && pixel.red < .25f && pixel.green < .25f
                        else -> pixel.red < .5f && pixel.blue < .5f && pixel.green < .5f
                    }
                }
                observed(photo, (System.nanoTime() - started) / 1_000_000)
            }
            mark("ready", "team-delete")
            compose.waitUntil(30_000) { published("team-delete") }
            compose.waitUntil(5_000) { repo.team.value.data?.profiles?.isEmpty() == true }
            compose.onNodeWithText("Formatierte Vorstellung").assertDoesNotExist()
            observed("team-delete")
            mark("ready", "offline")
            runBlocking { firestore.disableNetwork().await() }
            compose.waitUntil(5_000) { tracker.broadcastStatus.value == null }
            val previous = repo.pages.value.getValue("team")
            mark("offline", "offline")
            compose.waitUntil(30_000) { published("offline") }
            assertEquals(previous, repo.pages.value.getValue("team"))
            runBlocking { firestore.enableNetwork().await() }
            compose.waitUntil(5_000) { repo.pages.value["team"]?.heading == "Android nach Wiederverbindung" }
            compose.onNodeWithText("Android nach Wiederverbindung").assertIsDisplayed()
            observed("offline")
        } finally {
            repo.setForeground(false); tracker.stop()
            runBlocking { firestore.terminate().await() }
            app.delete()
        }
    }
}
