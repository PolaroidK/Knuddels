package de.solvex.radiomischwerk

import android.app.Activity
import android.app.Application
import android.provider.Settings
import androidx.test.core.app.ApplicationProvider
import de.solvex.androidtest.Kernaktion
import de.solvex.radiomischwerk.feature.wishbox.WishStatusTracker
import de.solvex.radiomischwerk.feature.wishbox.WishboxDependencies
import de.solvex.radiomischwerk.model.WishSubmission
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.robolectric.Shadows

/**
 * Kernaktion der Smartphone-App für den Grundtest: Ein Musikwunsch geht über die
 * Wunschschnittstelle der gestarteten App an die Moderation und bleibt als eigener
 * Wunsch erhalten. Debug-Builds verwenden dafür den steuerbaren Wunsch-Fake; es gibt
 * weder Netz noch echtes Backend.
 */
class WunschKernaktion : Kernaktion {
    init {
        // Robolectric bindet Dienste ohne echte Gegenstelle; der Player bleibt deshalb ohne
        // Wiedergabedienst und startet wie bei einer abgelehnten Verbindung ohne Audio.
        Shadows.shadowOf(ApplicationProvider.getApplicationContext<Application>())
            .declareActionUnbindable("androidx.media3.session.MediaSessionService")
        // Endlose Oberflächenanimationen liefen im angehaltenen Robolectric-Looper ohne Ende;
        // die App schaltet sie wie bei abgeschalteten Systemanimationen ab.
        Settings.Global.putFloat(
            ApplicationProvider.getApplicationContext<Application>().contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE, 0f,
        )
    }

    override fun ausfuehren(app: Activity) {
        val wunsch = abhaengigkeiten(app)
        val quittung = runBlocking { wunsch.wishRelayApi.submitWish(WishSubmission(KENNUNG, TEXT, "Grundtest")) }
        assertTrue("Die offene Wunschbox muss den Wunsch annehmen: ${quittung.message}", quittung.accepted)
        wunsch.wishStatusTracker.accepted(KENNUNG, TEXT, quittung.status)
    }

    override fun pruefen(app: Activity) {
        val wunsch = abhaengigkeiten(app)
        assertEquals("Die App zeigt den gesendeten Wunsch nicht als eigenen Wunsch.", TEXT, wunsch.wishStatusTracker.currentWish.value?.text)
        // Eine neu aufgebaute Wunschverfolgung liest den Wunsch wie nach einem Prozessneustart aus dem Gerätespeicher.
        val neu = WishStatusTracker(app, wunsch.wishRelayApi, wunsch.wearWishStateSync)
        assertEquals("Der eigene Wunsch muss einen Neustart überstehen.", KENNUNG, neu.currentWish.value?.submissionId)
        assertEquals(TEXT, neu.currentWish.value?.text)
    }

    private fun abhaengigkeiten(app: Activity): WishboxDependencies = app.application as WishboxDependencies

    private companion object {
        const val KENNUNG = "grundtest-wunsch-1"
        const val TEXT = "Grundtest-Band – Grundtest-Titel"
    }
}
