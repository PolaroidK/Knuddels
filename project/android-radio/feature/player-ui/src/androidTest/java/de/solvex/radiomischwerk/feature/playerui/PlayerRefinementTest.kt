package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

@OptIn(ExperimentalTestApi::class)
class PlayerRefinementTest {
    @get:Rule val compose = createComposeRule()
    data class Device(val name:String,val w:Int,val h:Int,val font:Float=1f)
    private val devices = listOf(Device("small",320,640),Device("normal",412,915),Device("landscape",800,360),
        Device("tablet",800,1280),Device("large-font",320,800,1.8f))
    private fun capture(name:String, dialog:Boolean=false) {
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") != "true") return
        val file=File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null),"screenshots/android-refined-$name.png")
        file.parentFile!!.mkdirs()
        val node=if(dialog) compose.onNode(isDialog()) else compose.onRoot()
        file.outputStream().use { check(node.captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)) }
    }
    @Test fun confirmedAutoDjRemainsVisibleWithoutStudioStatusAndKeepsWishboxClosed() {
        val now=System.currentTimeMillis()
        val ui=mutableStateOf(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
            track=TrackMetadata("Abendlicht","Beispielband"),autoDjUpdatedAtEpochMillis=now))
        val studio=mutableStateOf<WishboxStatus?>(null)
        compose.setContent { RadioMischWerkDesign {
            PlayerEntry(ui.value,{},broadcastStatus=studio.value,windowInsets=WindowInsets(0.dp))
        } }
        compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled()
        compose.onNodeWithTag("player-track-summary").performClick()
        compose.onNodeWithTag("player-info-moderation").assertTextEquals("MischWerk am Pult").assertIsDisplayed()
        compose.onNodeWithTag("player-info-topic").assertTextEquals("MischWerk Radio Show")
        capture("autodj",true)
        compose.runOnIdle { studio.value=WishboxStatus(false,true,"Beispielmoderation","Abendmusik",
            now,now,validUntilEpochMillis=now+40_000) }
        compose.onNodeWithTag("player-info-moderation").assertTextEquals("Live moderiert · Beispielmoderation")
        compose.runOnIdle { studio.value=studio.value!!.copy(validUntilEpochMillis=now-1) }
        compose.onNodeWithTag("player-info-moderation").assertTextEquals("MischWerk am Pult")
        compose.runOnIdle { ui.value=ui.value.copy(autoDjUpdatedAtEpochMillis=now-46_000) }
        compose.onNodeWithTag("player-info-moderation").assertTextEquals(
            InstrumentationRegistry.getInstrumentation().targetContext.getString(R.string.player_station_mode_unknown))
    }
    @Test fun vinylAndTransportShareTheMeasuredCenterAcrossAllPlayerLayouts() {
        compose.mainClock.autoAdvance=false
        val current=mutableStateOf(devices.first())
        val ticker=mutableStateOf(false)
        val timer=mutableStateOf(false)
        val title=mutableStateOf("Hold the Line")
        compose.setContent { val c=current.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.w.dp,c.h.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,c.font)) {
                    RadioMischWerkDesign {
                        val now=System.currentTimeMillis()
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,track=TrackMetadata(title.value,
                            if (title.value.length > 100) "Ein sehr langer Interpret mit vollständigem Namen ".repeat(8) else "Toto"),
                            sleepTimer=if(timer.value) SleepTimer.state(SleepTimer.start(30,0,1,true),1000) else null),{},
                            broadcastStatus=WishboxStatus(false,false,updatedAtEpochMillis=now,serverTimeEpochMillis=now,
                                ticker=if(ticker.value) RadioTicker("Synthetische Programminformation") else null),windowInsets=WindowInsets(0.dp))
                    }
                }
            }
        }
        for(c in devices) for(t in listOf(false,true)) for(s in listOf(false,true)) for(long in listOf(false,true)) {
            compose.runOnIdle { current.value=c;ticker.value=t;timer.value=s;title.value=if(long) "Ein langer Titel mit vielen Worten ".repeat(8) else "Hold the Line" }
            compose.mainClock.advanceTimeBy(100)
            val card=compose.onNodeWithTag("player-card").fetchSemanticsNode()
            val anchor=card.config[VinylCenterInCard]+card.boundsInRoot.topLeft
            val disc=compose.onNodeWithTag("player-vinyl-disc",useUnmergedTree=true).fetchSemanticsNode().boundsInRoot.center
            val transport=compose.onNodeWithTag("player-transport").fetchSemanticsNode().boundsInRoot.center
            android.util.Log.i("MwPlayerReview", "${c.name};ticker=$t;timer=$s;long=$long;cardDp=" +
                compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot().height.value)
            assertEquals(c.name,anchor.x,disc.x,.75f);assertEquals(c.name,anchor.y,disc.y,.75f)
            assertEquals(c.name,anchor.x,transport.x,.75f);assertEquals(c.name,anchor.y,transport.y,.75f)
            if(t && s && !long) capture("vinyl-${c.name}")
        }
    }
    @Test fun measuredArtistSizesKeepAConnectedBlockAndStablePlayerGeometry() {
        compose.mainClock.autoAdvance=false
        val title=mutableStateOf("Hold the Line")
        compose.setContent { DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(412.dp,915.dp))) {
            RadioMischWerkDesign { PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,track=TrackMetadata(title.value,"Toto")),{},windowInsets=WindowInsets(0.dp)) }
        } }
        val heights=mutableListOf<Float>();val timers=mutableListOf<Float>()
        for((index,value) in listOf("Hold the Line","Keep the Fire Burning Tonight","Ein außerordentlich langer Titel ".repeat(20)).withIndex()) {
            compose.runOnIdle { title.value=value };compose.mainClock.advanceTimeBy(100)
            compose.onNodeWithTag("player-track-title",useUnmergedTree=true).assertTextEquals("$value – Toto")
            heights+=compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot().height.value
            timers+=compose.onNodeWithTag("player-sleep-timer").getUnclippedBoundsInRoot().top.value
            compose.onNodeWithTag("player-volume-rail").assertDoesNotExist()
            if(index==0) capture("track-short")
            if(index==2) capture("track-long")
        }
        assertTrue(heights.all { kotlin.math.abs(it-heights.first())<.5f && it <= 100f })
        assertTrue(timers.all { kotlin.math.abs(it-timers.first())<.5f })
        compose.onNodeWithTag("player-track-summary").assertHasClickAction().performClick()
        compose.mainClock.advanceTimeBy(100)
        compose.onNodeWithTag("player-info-title").assertTextEquals("${title.value}")
        compose.onNodeWithTag("player-info-artist").assertTextEquals("Toto")
        compose.onNodeWithTag("player-info-close").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNode(isDialog()).assertDoesNotExist()
    }
    @Test fun vectorRatingBarKeepsAllValuesAccessibleWithoutHiddenActionRows() {
        val current=mutableStateOf(devices.first())
        val song=mutableStateOf(RatedSong("sample","Hold the Line","Toto",1000,0))
        compose.setContent { val c=current.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.w.dp,c.h.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,c.font)) {
                    RadioMischWerkDesign { SongRatingsPage(SongRatingsState(ChartsVisibility.VISIBLE,RecentSongRatings("2026-11",1000,listOf(song.value))),
                        {_,stars->song.value=song.value.copy(stars=stars)},{},{}) }
                }
            }
        }
        for(c in devices) {
            compose.runOnIdle {current.value=c;song.value=song.value.copy(stars=0,title="Hold the Line",artist="Toto")}
            compose.onNodeWithTag("rating-bar-sample").performScrollTo().assertIsDisplayed()
            if (c.w < 620 || c.font > 1.3f) {
                val row = compose.onNodeWithTag("rated-song-sample").getUnclippedBoundsInRoot()
                val bar = compose.onNodeWithTag("rating-bar-sample").getUnclippedBoundsInRoot()
                val feedback = compose.onNodeWithTag("rating-feedback-sample").getUnclippedBoundsInRoot()
                assertEquals("Sternleiste mittig: ${c.name}", (row.left.value + row.right.value) / 2, (bar.left.value + bar.right.value) / 2, .5f)
                assertEquals("Rückmeldung mittig: ${c.name}", (row.left.value + row.right.value) / 2, (feedback.left.value + feedback.right.value) / 2, .5f)
                val layout = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
                compose.onNodeWithText("Hold the Line").performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layout) }
                assertEquals(androidx.compose.ui.text.style.TextAlign.Center, layout.single().layoutInput.style.textAlign)
            }
            compose.onNodeWithTag("rating-actions-sample").assertDoesNotExist()
            compose.onNodeWithText("Noch nicht bewertet").assertExists()
            if(c.name=="tablet") assertTrue(compose.onNodeWithTag("rated-song-sample").getUnclippedBoundsInRoot().height<135.dp)
            for(value in 1..5) {
                compose.onNodeWithTag("rating-sample-$value").assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp).performClick().assertIsSelected()
                compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled,true)).assertCountEquals(value)
            }
            compose.runOnIdle {song.value=song.value.copy(stars=3)}
            compose.onNodeWithTag("rating-bar-sample").performScrollTo()
            capture("charts-${c.name}")
            compose.runOnIdle {song.value=song.value.copy(title="Vollständiger langer Songtitel ".repeat(12),artist="Langer Interpret ".repeat(10))}
            compose.onNodeWithText(song.value.artist).performScrollTo().assertIsDisplayed()
            compose.onNodeWithTag("rating-remove-sample").performScrollTo().performClick()
            compose.onNodeWithTag("rating-actions-sample").assertDoesNotExist()
        }
    }
}
