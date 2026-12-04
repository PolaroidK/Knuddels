package de.solvex.radiomischwerk.presentation

import android.os.Bundle
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.collectAsState
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.wear.ambient.AmbientLifecycleObserver
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.playerwearui.WearPlayerEntry
import de.solvex.radiomischwerk.feature.playerwearui.WearPlayerRemoteController

class MainActivity : ComponentActivity() {
    /** Fernsteuerung der gekoppelten Smartphone-App; der Grundtest prüft über sie die Kernaktion. */
    internal lateinit var remoteController: WearPlayerRemoteController
        private set
    private var isAmbient by mutableStateOf(false)
    private val ambientObserver by lazy {
        AmbientLifecycleObserver(this, mainExecutor, object : AmbientLifecycleObserver.AmbientLifecycleCallback {
            override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) {
                isAmbient = true
            }

            override fun onExitAmbient() {
                isAmbient = false
            }
        })
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        lifecycle.addObserver(ambientObserver)
        remoteController = WearPlayerRemoteController(this)
        setContent {
            RadioMischWerkDesign {
                val remoteState by remoteController.state.collectAsState()
                LifecycleStartEffect(remoteController) {
                    remoteController.start()
                    onStopOrDispose { remoteController.stop() }
                }
                WearPlayerEntry(
                    ui = remoteState.player,
                    wishStatus = remoteState.wishStatus,
                    phoneConnected = remoteState.phoneConnected,
                    onTogglePlayback = remoteController::togglePhonePlayback,
                    isAmbient = isAmbient,
                )
            }
        }
    }
}
