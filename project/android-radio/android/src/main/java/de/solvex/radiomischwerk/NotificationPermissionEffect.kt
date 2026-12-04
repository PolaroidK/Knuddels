package de.solvex.radiomischwerk

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import de.solvex.radiomischwerk.feature.playback.PlayerViewModel

/** Fragt die Benachrichtigungsberechtigung an, sobald der Player sie für einen Start benötigt. */
@Composable
internal fun PlayerNotificationPermissionEffect(viewModel: PlayerViewModel) {
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        viewModel.onNotificationPermissionResult(granted)
    }
    LaunchedEffect(viewModel) {
        viewModel.permissionRequests.collect {
            if (Build.VERSION.SDK_INT >= 33) {
                launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
            } else {
                viewModel.onNotificationPermissionResult(true)
            }
        }
    }
}
