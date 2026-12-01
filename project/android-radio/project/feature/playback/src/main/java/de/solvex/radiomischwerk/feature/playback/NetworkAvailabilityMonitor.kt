package de.solvex.radiomischwerk.feature.playback

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network

/** Meldet Verlust und Rückkehr des Standardnetzwerks; der Dienst übergibt beides als Zustandsereignis. */
internal class NetworkAvailabilityMonitor(
    context: Context,
    private val onLost: () -> Unit,
    private val onAvailable: () -> Unit,
) {
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private var callback: ConnectivityManager.NetworkCallback? = null

    fun start() {
        val manager = connectivity ?: return
        if (callback != null) return
        val registered = object : ConnectivityManager.NetworkCallback() {
            override fun onLost(network: Network) = onLost()
            override fun onAvailable(network: Network) = onAvailable()
        }
        callback = registered
        manager.registerDefaultNetworkCallback(registered)
    }

    fun stop() {
        callback?.let { connectivity?.unregisterNetworkCallback(it) }
        callback = null
    }
}
