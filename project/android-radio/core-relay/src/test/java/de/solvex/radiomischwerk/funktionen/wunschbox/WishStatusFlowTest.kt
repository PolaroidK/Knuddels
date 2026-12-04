package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.data.relay.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.test.*
import org.junit.Assert.*
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class WishStatusFlowTest {
    @Test fun ownWishFallbackPreservesHistoricalAndDiscardedStatesWithoutOverlappingReads() = runTest {
        var active = 0
        var maximum = 0
        var reads = 0
        val values = mutableListOf<WishStatus?>()
        val api = object : WishRelayApi {
            override suspend fun getStatus(): WishboxStatus = error("Nicht benötigt")
            override suspend fun submitWish(submission: WishSubmission): WishReceipt = error("Nicht benötigt")
            override suspend fun getWishStatus(submissionId: String): WishStatus {
                assertEquals("own-id", submissionId)
                reads++; active++; maximum = maxOf(maximum, active)
                try {
                    if (reads == 1) delay(30_000)
                    return if (reads == 2) WishStatus(WishState.PLAYING, 4) else WishStatus(WishState.DISCARDED)
                } finally { active-- }
            }
        }
        val job = backgroundScope.launch { api.observeWishStatus("own-id").collect { values += it } }
        runCurrent(); advanceTimeBy(10_001); runCurrent(); assertNull(values.last())
        advanceTimeBy(10_000); runCurrent(); assertEquals(WishState.PLAYING, values.last()!!.state)
        advanceTimeBy(10_000); runCurrent(); assertEquals(WishState.DISCARDED, values.last()!!.state)
        assertEquals(1, maximum)
        job.cancel(); advanceTimeBy(30_000); runCurrent(); assertEquals(3, reads)
    }
    @Test fun pollingFallbackIsBoundedAndRecoversWithoutOverlappingRequests() = runTest {
        var calls = 0
        var active = 0
        var maxActive = 0
        val values = mutableListOf<WishboxStatus?>()
        val api = object : WishRelayApi {
            override suspend fun getStatus(): WishboxStatus {
                calls++; active++; maxActive = maxOf(maxActive, active)
                try {
                    if (calls == 1) delay(30_000)
                    if (calls == 2) error("Künstlicher Abruffehler")
                    return WishboxStatus(true, false, updatedAtEpochMillis = 1, serverTimeEpochMillis = 1)
                } finally { active-- }
            }
            override suspend fun submitWish(submission: WishSubmission): WishReceipt = error("Nicht benötigt")
            override suspend fun getWishStatus(submissionId: String): WishStatus = error("Nicht benötigt")
        }
        val job = backgroundScope.launch { api.observeStatus().collect { values += it } }
        runCurrent()
        assertEquals(listOf<WishboxStatus?>(null), values)
        advanceTimeBy(10_001); runCurrent(); assertEquals(0, active); assertNull(values.last())
        advanceTimeBy(10_000); runCurrent(); assertEquals(2, calls); assertNull(values.last())
        advanceTimeBy(10_000); runCurrent(); assertTrue(values.last()!!.wishboxOpen); assertEquals(1, maxActive)
        job.cancel(); advanceTimeBy(30_000); runCurrent(); assertEquals(3, calls)
    }
}
