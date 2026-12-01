package de.solvex.radiomischwerk.data.station

import android.content.Context
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Nur explizite Debug-Vorführung; der Release verwendet immer die Firebase-Anbindung. */
class AssetPublicRadioPreviewDataSource(context: Context) : PublicRadioDataSource {
    private val application = context.applicationContext
    private suspend fun read() = withContext(Dispatchers.IO) {
        application.assets.open("public-radio-preview.json").bufferedReader().use { PublicRadioCacheCodec.decode(it.readText()) }
    }
    override suspend fun getTeam() = read().team?.data ?: error("Teamvorschau fehlt")
    override suspend fun getSchedule(monday: String) = read().weeks[monday]?.data ?: error("Vorschauwoche fehlt")
    override suspend fun getPageContent(pageId: String) = read().pages[pageId] ?: error("Vorschautext fehlt")
}
