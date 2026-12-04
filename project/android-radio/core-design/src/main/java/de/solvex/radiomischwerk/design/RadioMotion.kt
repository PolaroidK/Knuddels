package de.solvex.radiomischwerk.design

import android.content.*
import android.database.ContentObserver
import android.os.*
import android.provider.Settings
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext

/** Systemanimationen und Energiesparen gelten auch für dekorative Goldreflexe. */
@Composable
fun rememberRadioMotionAllowed(): Boolean {
    val context = LocalContext.current.applicationContext
    val power = remember(context) { context.getSystemService(PowerManager::class.java) }
    var animationsEnabled by remember(context) { mutableStateOf(context.systemAnimationsEnabled()) }
    var powerSave by remember { mutableStateOf(power.isPowerSaveMode) }
    DisposableEffect(context, power) {
        fun update() {
            animationsEnabled = context.systemAnimationsEnabled()
            powerSave = power.isPowerSaveMode
        }
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) = update()
        }
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) = update()
        }
        context.contentResolver.registerContentObserver(
            Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, observer,
        )
        val filter = IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else {
            @Suppress("DEPRECATION")
            context.registerReceiver(receiver, filter)
        }
        update()
        onDispose {
            context.contentResolver.unregisterContentObserver(observer)
            context.unregisterReceiver(receiver)
        }
    }
    return animationsEnabled && !powerSave
}

private fun Context.systemAnimationsEnabled() =
    Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
