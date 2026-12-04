package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class StartupPresentationTest {
    @get:Rule val compose = createComposeRule()

    @Test fun christmasStageFitsCompletelyDuringStartup() {
        compose.setContent { RadioMischWerkDesign(christmas = true) {
            RadioStartupScene({ .5f }, {}, christmas = true)
        } }
        val frame = compose.onNodeWithTag("startup-scene").getUnclippedBoundsInRoot()
        val stage = compose.onNodeWithTag("startup-stage", useUnmergedTree = true).getUnclippedBoundsInRoot()
        assertTrue(stage.left >= frame.left && stage.right <= frame.right)
        assertTrue(stage.top >= frame.top && stage.bottom <= frame.bottom)
        assertEquals(1200f / 675f, (stage.right - stage.left) / (stage.bottom - stage.top), .02f)
    }

    @Test fun wholeStageFitsOnANarrowScreenAndKeepsItsAspectRatio() {
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { RadioStartupScene({ .5f }, {}) }
        } }
        val frame = compose.onNodeWithTag("startup-scene").getUnclippedBoundsInRoot()
        val stage = compose.onNodeWithTag("startup-stage", useUnmergedTree = true).getUnclippedBoundsInRoot()
        assertTrue(stage.left >= frame.left && stage.right <= frame.right)
        assertTrue(stage.top >= frame.top && stage.bottom <= frame.bottom)
        assertEquals(1609f / 977f, (stage.right - stage.left) / (stage.bottom - stage.top), .02f)
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true") {
            val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null), "screenshots/android-splash.png")
            file.parentFile!!.mkdirs()
            file.outputStream().use { check(compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
        }
    }

    @Test fun contentStartsBehindTheSceneAndTappingSkipsWithoutPressingAnUnderlyingControl() {
        compose.mainClock.autoAdvance = false
        val state = StartupPresentationState()
        var contentStarted = false
        var presses = 0
        compose.setContent { RadioMischWerkDesign { RadioStartupHost(state, motionEnabled = true) {
            SideEffect { contentStarted = true }
            Box(Modifier.fillMaxSize().clickable { presses++ }) { Text("Radio bereit") }
        } } }
        compose.mainClock.advanceTimeByFrame()
        compose.runOnIdle { assertTrue(contentStarted); assertFalse(state.completed) }
        compose.onNodeWithTag("startup-scene").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("startup-scene").assertDoesNotExist()
        compose.onNodeWithText("Radio bereit").assertIsDisplayed()
        compose.runOnIdle { assertEquals(0, presses) }
    }

    @Test fun finishingTheAnimationDoesNotReplayWhenTheContentIsRecreated() {
        compose.mainClock.autoAdvance = false
        val state = StartupPresentationState()
        val generation = mutableStateOf(0)
        compose.setContent { RadioMischWerkDesign { key(generation.value) { RadioStartupHost(state, motionEnabled = true) { Text("Radio bereit") } } } }
        compose.mainClock.advanceTimeBy(1_300)
        val halfway = state.progress
        compose.runOnIdle { generation.value++ }
        compose.mainClock.advanceTimeByFrame()
        compose.runOnIdle { assertTrue(state.progress >= halfway) }
        compose.mainClock.advanceTimeBy(1_000)
        compose.onNodeWithTag("startup-scene").assertExists()
        compose.mainClock.advanceTimeBy(400)
        compose.onNodeWithTag("startup-scene").assertDoesNotExist()
        compose.runOnIdle { assertTrue(state.completed); generation.value++ }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("startup-scene").assertDoesNotExist()
        compose.onNodeWithText("Radio bereit").assertIsDisplayed()
    }

    @Test fun reducedMotionKeepsTheStaticStageForTheSameDurationAndCanBeSkipped() {
        compose.mainClock.autoAdvance = false
        val state = StartupPresentationState()
        compose.setContent { RadioMischWerkDesign { RadioStartupHost(state, motionEnabled = false) { Text("Radio bereit") } } }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("startup-scene").assertExists()
        compose.mainClock.advanceTimeBy(2_300)
        compose.runOnIdle { assertFalse(state.completed) }
        compose.mainClock.advanceTimeBy(400)
        compose.onNodeWithTag("startup-scene").assertDoesNotExist()
        compose.onNodeWithText("Radio bereit").assertIsDisplayed()
        compose.runOnIdle { assertTrue(state.completed) }
    }

    @Test fun animationWaitsUntilTheSystemSplashHasBeenRemoved() {
        compose.mainClock.autoAdvance = false
        val state = StartupPresentationState()
        val visible = mutableStateOf(false)
        compose.setContent { RadioMischWerkDesign { RadioStartupHost(state, motionEnabled = true, readyToAnimate = visible.value) { Text("Radio bereit") } } }
        compose.mainClock.advanceTimeBy(2_000)
        compose.onNodeWithTag("startup-scene").assertExists()
        compose.runOnIdle { assertFalse(state.completed); visible.value = true }
        compose.mainClock.advanceTimeBy(2_700)
        compose.onNodeWithTag("startup-scene").assertDoesNotExist()
        compose.runOnIdle { assertTrue(state.completed) }
    }
}
