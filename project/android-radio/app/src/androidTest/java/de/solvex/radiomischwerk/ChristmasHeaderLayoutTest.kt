package de.solvex.radiomischwerk

import android.content.Context
import android.graphics.Bitmap
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.rules.RuleChain
import org.junit.rules.TestRule

/** Kopfschmuck von Wunschbox und Sendeplan im Weihnachtsmodus in der aktuellen Gerätekonfiguration. */
class ChristmasHeaderLayoutTest {
    private val compose = createAndroidComposeRule<MainActivity>()

    // Vor dem Activity-Start denselben bestätigten Weihnachtsstand vorlegen, den MainActivity zwischenspeichert.
    // Danach den vorherigen Stand zurücklegen, damit folgende Tests im selben Prozess unverändert starten.
    @get:Rule val rules: TestRule = RuleChain.outerRule(object : ExternalResource() {
        private var previous: String? = null
        private val preferences by lazy {
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            val primary = com.google.firebase.FirebaseApp.getApps(context).firstOrNull { it.name == "[DEFAULT]" }
            val projectId = if (BuildConfig.FIREBASE_CONFIGURED) primary?.options?.projectId else null
            val host = BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST
            val environment = if (host.isBlank()) "server" else "emulator_${host}_${BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT}"
            context.getSharedPreferences("seasonal_appearance_${projectId}_${environment}", Context.MODE_PRIVATE)
        }
        override fun before() {
            previous = preferences.getString("appearance", null)
            preferences.edit().putString("appearance", "christmas").commit()
        }
        override fun after() {
            preferences.edit().apply { if (previous == null) remove("appearance") else putString("appearance", previous) }.commit()
        }
    }).around(compose)

    @Test fun decorationLeavesHeadingsAndTargetsFree() {
        val args = InstrumentationRegistry.getArguments()
        val case = args.getString("christmasHeaderCase") ?: "default"
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        for (route in listOf("wunschbox", "sendeplan")) {
            compose.onNodeWithTag("navigation-$route").performClick()
            if (route == "wunschbox") {
                compose.waitUntil(5_000) { app.wishStatusTracker.broadcastStatus.value?.wishboxOpen == true }
                compose.onNodeWithTag("navigation-wunschbox").performClick()
            }
            compose.waitUntil(5_000) {
                compose.onAllNodesWithTag("christmas-header-decoration", useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()
            }
            // Bei großer Schrift liegt der Seitenkopf unter dem Player; wie beim Bedienen dorthin scrollen.
            val decoration = compose.onNodeWithTag("christmas-header-decoration", useUnmergedTree = true)
                .performScrollTo().assertIsDisplayed().fetchSemanticsNode().boundsInRoot
            val headings = compose.onAllNodes(isHeading(), useUnmergedTree = true).fetchSemanticsNodes()
            assertTrue("$route: keine Überschrift gefunden", headings.isNotEmpty())
            val ornaments = listOf("christmas-header-bow", "christmas-header-fir").map {
                compose.onNodeWithTag(it, useUnmergedTree = true).fetchSemanticsNode().boundsInRoot
            }
            for (heading in headings) for (ornament in ornaments) {
                assertTrue("$route: Kopfschmuck $ornament überdeckt Überschrift ${heading.boundsInRoot}",
                    !heading.boundsInRoot.overlaps(ornament))
            }
            val density = compose.activity.resources.displayMetrics.density
            val root = compose.activity.window.decorView
            val clickable = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).fetchSemanticsNodes()
                .filter { node ->
                    val b = node.boundsInRoot
                    SemanticsProperties.Disabled !in node.config && b.width > 0f && b.height > 0f &&
                        b.top >= 0f && b.bottom <= root.height
                }
            for (node in clickable) {
                val b = node.touchBoundsInRoot
                assertTrue("$route: Bedienziel ${node.config} misst ${b.width / density} × ${b.height / density} dp",
                    b.width / density >= 47.5f && b.height / density >= 47.5f)
            }
            compose.waitForIdle()
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            android.os.SystemClock.sleep(500)
            val file = File(app.getExternalFilesDir(null), "screenshots/android-xmas-$route-$case.png")
            file.parentFile!!.mkdirs()
            val bitmap = checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot())
            file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        }
    }
}
