package de.solvex.radiomischwerk.feature.playerwearui

import android.content.Context
import android.net.Uri
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.DataMap
import com.google.android.gms.wearable.Wearable
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.WearDataContract
import de.solvex.radiomischwerk.model.WishStatus
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class WearRemotePlayerState(
    val player: PlayerUiModel = PlayerUiModel(PlayerDisplayStatus.PRUEFT),
    val wishStatus: WishStatus? = null,
    val phoneConnected: Boolean? = null,
)

/** Empfängt den Smartphone-Zustand und sendet Wiedergabebefehle an die gekoppelte Smartphone-App. */
class WearPlayerRemoteController(context: Context) : DataClient.OnDataChangedListener {
    private val appContext = context.applicationContext
    private val dataClient = Wearable.getDataClient(appContext)
    private val mutableState = MutableStateFlow(WearRemotePlayerState())
    val state: StateFlow<WearRemotePlayerState> = mutableState.asStateFlow()
    private var connectionScope: CoroutineScope? = null
    private var generation = 0

    fun start() {
        if (connectionScope != null) return
        val current = ++generation
        connectionScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate).also { scope ->
            scope.launch {
                while (isActive) {
                    updatePhoneConnection(current)
                    delay(5_000)
                }
            }
        }
        dataClient.addListener(this, Uri.parse("wear://*/"), DataClient.FILTER_PREFIX)
        readCurrentState(current)
    }

    private fun readCurrentState(current: Int) {
        dataClient.getDataItems(Uri.parse("wear://*/"), DataClient.FILTER_PREFIX)
            .addOnSuccessListener { items ->
                try {
                    if (current == generation && connectionScope != null) items.forEach { applyDataItem(it) }
                } finally {
                    items.release()
                }
            }
    }

    fun stop() {
        ++generation
        connectionScope?.cancel()
        connectionScope = null
        dataClient.removeListener(this)
        setPhoneConnected(false)
    }

    fun togglePhonePlayback() {
        if (connectionScope == null || mutableState.value.phoneConnected != true) return
        val current = generation
        Wearable.getNodeClient(appContext).connectedNodes.addOnSuccessListener { nodes ->
            if (current != generation || connectionScope == null) return@addOnSuccessListener
            setPhoneConnected(nodes.isNotEmpty())
            nodes.forEach { node ->
                Wearable.getMessageClient(appContext).sendMessage(
                    node.id,
                    WearDataContract.PLAYBACK_TOGGLE_PATH,
                    ByteArray(0),
                )
            }
        }.addOnFailureListener { if (current == generation) setPhoneConnected(false) }
    }

    private fun updatePhoneConnection(current: Int) {
        Wearable.getNodeClient(appContext).connectedNodes.addOnSuccessListener { nodes ->
            if (current != generation || connectionScope == null) return@addOnSuccessListener
            val reconnected = nodes.isNotEmpty() && mutableState.value.phoneConnected != true
            setPhoneConnected(nodes.isNotEmpty())
            if (reconnected) readCurrentState(current)
        }.addOnFailureListener { if (current == generation) setPhoneConnected(false) }
    }

    private fun setPhoneConnected(connected: Boolean) {
        val previous = mutableState.value
        mutableState.value = previous.copy(phoneConnected = connected,
            player = if (connected) previous.player else previous.player.copy(
                displayStatus = PlayerDisplayStatus.STATUS_UNBEKANNT, wantsPlayback = false))
    }

    override fun onDataChanged(events: DataEventBuffer) {
        if (connectionScope == null) return
        events.forEach { event ->
            if (event.type == DataEvent.TYPE_CHANGED) applyDataItem(event.dataItem)
            if (event.type == DataEvent.TYPE_DELETED && event.dataItem.uri.path == WearDataContract.PLAYER_STATE_PATH) setPhoneConnected(false)
            if (event.type == DataEvent.TYPE_DELETED && event.dataItem.uri.path == WearDataContract.WISH_STATE_PATH) {
                mutableState.value = mutableState.value.copy(wishStatus = null)
            }
        }
    }

    private fun applyDataItem(item: com.google.android.gms.wearable.DataItem) {
        if (item.uri.path !in setOf(WearDataContract.PLAYER_STATE_PATH, WearDataContract.WISH_STATE_PATH)) return
        val map = DataMapItem.fromDataItem(item).dataMap
        acceptDataMap(item.uri.path, map)
    }

    internal fun acceptDataMap(path: String?, map: DataMap) {
        when (path) {
            WearDataContract.PLAYER_STATE_PATH -> {
                mutableState.value = mutableState.value.copy(player = WearDataContract.readPlayerState(DataMapReader(map)))
            }
            WearDataContract.WISH_STATE_PATH -> {
                mutableState.value = mutableState.value.copy(wishStatus = WearDataContract.readWishState(DataMapReader(map)))
            }
        }
    }
}

private class DataMapReader(private val map: DataMap) : WearDataContract.Reader {
    override fun getString(key: String): String? = map.getString(key)
    override fun getBoolean(key: String): Boolean = map.getBoolean(key)
    override fun getInt(key: String, defaultValue: Int): Int = map.getInt(key, defaultValue)
}
