package de.solvex.radiomischwerk

import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.AppCheckProvider
import com.google.firebase.appcheck.AppCheckToken
import com.google.firebase.appcheck.FirebaseAppCheck

/** Beide Auth-Sitzungen gehören zu derselben Android-App und nutzen deren Geräteattestierung. */
internal object EditorAppCheckSetup {
    fun install(editor: FirebaseApp, primary: FirebaseApp) {
        FirebaseAppCheck.getInstance(editor).installAppCheckProviderFactory {
            AppCheckProvider {
                FirebaseAppCheck.getInstance(primary).getAppCheckToken(false).continueWith { task ->
                    val result = task.getResult(Exception::class.java)
                    object : AppCheckToken() {
                        override fun getToken() = result.token
                        override fun getExpireTimeMillis() = result.expireTimeMillis
                    }
                }
            }
        }
    }
}
