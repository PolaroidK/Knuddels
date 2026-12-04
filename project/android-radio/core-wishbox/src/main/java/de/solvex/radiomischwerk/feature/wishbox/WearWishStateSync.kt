package de.solvex.radiomischwerk.feature.wishbox

import android.content.Context
import com.google.android.gms.wearable.DataMap
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import de.solvex.radiomischwerk.model.WearDataContract
import de.solvex.radiomischwerk.model.WishStatus

/** Sendet den neuesten eigenen Wunschstatus des Smartphones an die nur lesende Uhr. */
class WearWishStateSync(context: Context) {
    private val dataClient = Wearable.getDataClient(context.applicationContext)

    fun publish(submissionId: String, status: WishStatus) {
        val request = PutDataMapRequest.create(WearDataContract.WISH_STATE_PATH).apply {
            WearDataContract.writeWishState(DataMapWriter(dataMap), submissionId, status, System.currentTimeMillis())
        }.asPutDataRequest().setUrgent()
        dataClient.putDataItem(request)
    }
}

private class DataMapWriter(private val map: DataMap) : WearDataContract.Writer {
    override fun putString(key: String, value: String) = map.putString(key, value)
    override fun putBoolean(key: String, value: Boolean) = map.putBoolean(key, value)
    override fun putInt(key: String, value: Int) = map.putInt(key, value)
    override fun putLong(key: String, value: Long) = map.putLong(key, value)
}
