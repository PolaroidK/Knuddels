package de.solvex.radiomischwerk

import androidx.test.platform.app.InstrumentationRegistry
import com.google.firebase.FirebaseApp
import de.solvex.radiomischwerk.data.station.FirebaseRadioSession
import de.solvex.radiomischwerk.data.station.FirebaseSongRatingsApi
import java.io.File
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assume.assumeTrue
import org.junit.Test

/** Explizite reine Leseprüfung; normale UI-Läufe bleiben vollständig synthetisch. */
class ChartsReadinessProbeTest {
    @Test fun configuredFirebaseReturnsCentralVisibilityAndRecentSongs() = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("chartsReadiness") == "true")
        check(BuildConfig.FIREBASE_CONFIGURED && BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST.isBlank() &&
            BuildConfig.FIREBASE_AUTH_EMULATOR_HOST.isBlank())
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val app = FirebaseApp.getApps(context).firstOrNull() ?: checkNotNull(FirebaseApp.initializeApp(context))
        FirebaseAppCheckSetup.install(app)
        val session = FirebaseRadioSession(app)
        val api = FirebaseSongRatingsApi(app, BuildConfig.FIREBASE_FUNCTIONS_REGION,
            authenticate = { session.ensureAuthenticated() })
        val visible = api.getVisibility()
        val recent = if (visible) api.getRecent() else null
        val result = JSONObject().put("centralVisibility", visible).put("recentRead", recent != null)
            .put("songCount", recent?.songs?.size ?: 0).put("month", recent?.month ?: JSONObject.NULL)
            .put("submittedVotes", 0)
        File(context.getExternalFilesDir(null), "charts-readiness.json").writeText(result.toString())
    }
}
