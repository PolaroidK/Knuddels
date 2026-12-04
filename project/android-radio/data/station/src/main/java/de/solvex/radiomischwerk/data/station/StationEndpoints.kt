package de.solvex.radiomischwerk.data.station

object StationEndpoints {
    const val stream = "https://mischwerk.sp.radio.fm/stream"
    const val status = "https://mischwerk.sp.radio.fm/statistics?json=1"
    const val currentTrack = "https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicStationState"
    const val broadcastMode = "https://mischwerk.sp.radio.fm/scripts/whoIsLive.php"
    const val history = "https://mischwerk.spcast.eu:9000/sp/cache/history/history.json"

    const val statusIntervalMillis = 30_000L
    const val broadcastModeIntervalMillis = 5_000L
    const val currentTrackFallbackIntervalMillis = 1_000L
    const val historyIntervalMillis = 15_000L
    const val errorRetryMillis = 30_000L
    const val requestTimeoutMillis = 10_000
}
