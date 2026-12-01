package de.solvex.radiomischwerk.screenshots

import android.graphics.Bitmap
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.playerwearui.WearPlayerEntry
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.TrackMetadata
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class StoreScreenshotTest {
    @get:Rule val compose = createComposeRule()

    @Test fun captureRoundWearLayoutWithSyntheticPhoneState() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true")
        compose.setContent {
            RadioMischWerkDesign {
                Box(Modifier.size(192.dp).background(Color.Black).testTag("store-screenshot")) {
                  Box(Modifier.fillMaxSize().clip(CircleShape)) {
                    WearPlayerEntry(
                        ui = PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
                            track = TrackMetadata("Abendlicht", "Beispielband")),
                        wishStatus = null, phoneConnected = true, onTogglePlayback = {},
                    )
                  }
                }
            }
        }
        compose.waitForIdle()
        val context = InstrumentationRegistry.getInstrumentation().context
        val file = File(context.getExternalFilesDir(null), "screenshots/wear-player.png")
        file.parentFile!!.mkdirs()
        file.outputStream().use {
            check(compose.onNodeWithTag("store-screenshot").captureToImage().asAndroidBitmap()
                .compress(Bitmap.CompressFormat.PNG, 100, it))
        }
    }
}
