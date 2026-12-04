package de.solvex.radiomischwerk.feature.wishbox

import android.content.Context
import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.TrackedWish
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.WishboxFreshness
import de.solvex.radiomischwerk.model.withDeliveryTimeout
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

/** Verfolgt nur den zuletzt vom Smartphone gesendeten Wunsch und teilt dessen Status nur lesend. */
class WishStatusTracker(
    context: Context,
    private val api: WishRelayApi,
    private val wearSync: WearWishStateSync,
) {
    private val preferences = context.applicationContext.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutableStatus = MutableStateFlow(readStatus())
    private val mutableSubmissionId = MutableStateFlow(preferences.getString(KEY_SUBMISSION_ID, null))
    private val mutableWishText = MutableStateFlow(preferences.getString(KEY_WISH_TEXT, null))
    private val mutableCurrentWish = MutableStateFlow(preferences.getString(KEY_SUBMISSION_ID, null)?.let { id ->
        mutableStatus.value?.let { TrackedWish(id, mutableWishText.value.orEmpty(), it) }
    })
    val currentWish = mutableCurrentWish.asStateFlow()
    private val mutableBroadcastStatus = MutableStateFlow<WishboxStatus?>(null)
    val status = mutableStatus.asStateFlow()
    val wishText = mutableWishText.asStateFlow()
    val broadcastStatus = mutableBroadcastStatus.asStateFlow()
    private var pollingJob: Job? = null
    private var stationJob: Job? = null
    private var broadcastExpiryJob: Job? = null
    private var deliveryExpiryJob: Job? = null
    private var stationGeneration = 0L

    @Synchronized fun start() {
        if (pollingJob?.isActive == true) return
        val storedId = preferences.getString(KEY_SUBMISSION_ID, null)
        if (storedId != null) mutableStatus.value?.let { publish(storedId, it) }
        observeStation()
        pollingJob = scope.launch {
            mutableSubmissionId.collectLatest { submissionId ->
                if (submissionId != null) api.observeWishStatus(submissionId).collect { current ->
                    if (current != null) publish(submissionId, current)
                }
            }
        }
    }

    @Synchronized fun stop() {
        stationGeneration++
        pollingJob?.cancel()
        pollingJob = null
        stationJob?.cancel()
        stationJob = null
        broadcastExpiryJob?.cancel()
        broadcastExpiryJob = null
        deliveryExpiryJob?.cancel()
        deliveryExpiryJob = null
        mutableBroadcastStatus.value = null
    }

    fun accepted(submissionId: String, wishText: String, status: WishStatus) {
        preferences.edit().putString(KEY_SUBMISSION_ID, submissionId).putString(KEY_WISH_TEXT, wishText).apply()
        mutableWishText.value = wishText
        publish(submissionId, status)
        mutableSubmissionId.value = submissionId
    }

    fun update(submissionId: String, status: WishStatus) {
        if (preferences.getString(KEY_SUBMISSION_ID, null) != submissionId) return
        publish(submissionId, status)
    }


    /** Eine CLOSED-Quittung sperrt alle Verbraucher bis zur neuen Serverbestätigung. */
    @Synchronized fun rejectClosed() {
        val generation = ++stationGeneration
        mutableBroadcastStatus.value = null
        broadcastExpiryJob?.cancel()
        stationJob?.cancel()
        stationJob = scope.launch { delay(5_000); collectStation(generation) }
    }

    private fun observeStation() { val generation = ++stationGeneration; stationJob = scope.launch { collectStation(generation) } }

    private suspend fun collectStation(generation: Long) {
        api.observeStatus().collect { received -> publishStation(generation, received) }
    }

    @Synchronized private fun publishStation(generation: Long, received: WishboxStatus?) {
            if (generation != stationGeneration) return
            // Frische und Studio-Lease begrenzen die Projektion gemeinsam; nach dem früheren Ende
            // gibt der Tracker sie frei, damit Verbraucher ohne eigenen Takt neu auswerten.
            val current = received?.takeIf { WishboxFreshness.validityRemainingMillis(it, System.currentTimeMillis()) > 0L }
            broadcastExpiryJob?.cancel()
            mutableBroadcastStatus.value = current
            if (current != null) {
                broadcastExpiryJob = scope.launch {
                    delay(WishboxFreshness.validityRemainingMillis(current, System.currentTimeMillis()))
                    mutableBroadcastStatus.compareAndSet(current, null)
                }
            }
    }

    private fun publish(submissionId: String, received: WishStatus) {
        if (preferences.getString(KEY_SUBMISSION_ID, null) != submissionId) return
        val status = received.withDeliveryTimeout(System.currentTimeMillis())
        preferences.edit()
            .putString(KEY_STATE, status.state.name)
            .putInt(KEY_POSITION, status.position ?: -1)
            .putLong(KEY_DELIVERY_DEADLINE, status.deliveryDeadlineEpochMillis ?: 0L)
            .apply()
        mutableStatus.value = status
        mutableCurrentWish.value = TrackedWish(submissionId, mutableWishText.value.orEmpty(), status)
        wearSync.publish(submissionId, status)
        deliveryExpiryJob?.cancel()
        deliveryExpiryJob = null
        val deadline = status.deliveryDeadlineEpochMillis
        if (status.state == WishState.PENDING && deadline != null) {
            deliveryExpiryJob = scope.launch {
                delay((deadline - System.currentTimeMillis()).coerceAtLeast(0))
                if (mutableStatus.value == status && preferences.getString(KEY_SUBMISSION_ID, null) == submissionId) {
                    publish(submissionId, status.withDeliveryTimeout(System.currentTimeMillis()))
                }
            }
        }
    }

    private fun readStatus(): WishStatus? {
        val state = preferences.getString(KEY_STATE, null)?.let { name ->
            runCatching { WishState.valueOf(name) }.getOrNull()
        } ?: return null
        val position = preferences.getInt(KEY_POSITION, -1).takeIf { it > 0 }
        val deadline = preferences.getLong(KEY_DELIVERY_DEADLINE, 0L).takeIf { it > 0L }
        return WishStatus(state, position, deadline).withDeliveryTimeout(System.currentTimeMillis())
    }

    companion object {
        private const val PREFERENCES = "wish_status_tracker"
        private const val KEY_SUBMISSION_ID = "submission_id"
        private const val KEY_WISH_TEXT = "wish_text"
        private const val KEY_STATE = "state"
        private const val KEY_POSITION = "position"
        private const val KEY_DELIVERY_DEADLINE = "delivery_deadline"
    }
}
