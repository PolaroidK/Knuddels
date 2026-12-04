package de.solvex.radiomischwerk.presentation

import android.app.Activity
import android.app.Application
import android.provider.Settings
import androidx.test.core.app.ApplicationProvider
import de.solvex.androidtest.Kernaktion
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals

/**
 * Kernaktion der Watch-App für den Grundtest: Die Uhr ist eine reine Fernsteuerung der
 * Smartphone-App und speichert selbst nichts. Ohne gekoppeltes Smartphone darf der
 * Wiedergabeknopf nichts auslösen; die Uhr zeigt dann weder eine Verbindung noch eine
 * gewünschte Wiedergabe, auch nicht nach einem Neustart der Aktivität.
 */
class FernsteuerungKernaktion : Kernaktion {
    init {
        // Endlose Oberflächenanimationen liefen im angehaltenen Robolectric-Looper ohne Ende;
        // die Uhr schaltet sie wie bei abgeschalteten Systemanimationen ab.
        Settings.Global.putFloat(
            ApplicationProvider.getApplicationContext<Application>().contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE, 0f,
        )
    }

    override fun ausfuehren(app: Activity) {
        steuerung(app).togglePhonePlayback()
    }

    override fun pruefen(app: Activity) {
        val zustand = steuerung(app).state.value
        assertNotEquals("Ohne Smartphone darf die Uhr keine Verbindung melden.", true, zustand.phoneConnected)
        assertFalse("Ohne Smartphone darf keine Wiedergabe angefordert sein.", zustand.player.wantsPlayback)
    }

    private fun steuerung(app: Activity) = (app as MainActivity).remoteController
}
