package de.solvex.radiomischwerk.data.relay

import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishboxStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.withTimeoutOrNull

interface WishRelayApi {
    suspend fun getStatus(): WishboxStatus

    fun observeStatus(): Flow<WishboxStatus?> = flow {
        emit(null)
        while (true) {
            val status = try { withTimeoutOrNull(10_000) { getStatus() } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { null }
            emit(status)
            delay(10_000)
        }
    }

    suspend fun submitWish(submission: WishSubmission): WishReceipt

    suspend fun getWishStatus(submissionId: String): WishStatus

    /** Nur eigener Status; Firebase überschreibt den Fallback mit Änderungssignalen. */
    fun observeWishStatus(submissionId: String): Flow<WishStatus?> = flow {
        while (true) {
            val status = try { withTimeoutOrNull(10_000) { getWishStatus(submissionId) } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { null }
            emit(status)
            delay(10_000)
        }
    }
}
