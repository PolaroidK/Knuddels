package com.google.android.wearable.compat;

import android.app.Activity;
import android.os.Bundle;
import java.io.FileDescriptor;
import java.io.PrintWriter;

/**
 * Ersatz der Wear-Systembibliothek com.google.android.wearable für Robolectric.
 *
 * Auf der Uhr stellt das System diese Klasse bereit; androidx.wear bindet sie nur zur
 * Übersetzung ein, die veröffentlichte Bibliothek enthält ausschließlich Stubs. Im
 * Grundtest verhält sich die Uhr wie ein Gerät, das nie in den Umgebungsmodus wechselt.
 */
public class WearableActivityController {
    public static final String EXTRA_BURN_IN_PROTECTION = "com.google.android.wearable.compat.extra.BURN_IN_PROTECTION";
    public static final String EXTRA_LOWBIT_AMBIENT = "com.google.android.wearable.compat.extra.LOWBIT_AMBIENT";

    public WearableActivityController(String tag, Activity activity, AmbientCallback callback) {
    }

    public void onCreate() {
    }

    public void onResume() {
    }

    public void onPause() {
    }

    public void onStop() {
    }

    public void onDestroy() {
    }

    public final void setAmbientEnabled() {
    }

    public final void setAutoResumeEnabled(boolean enabled) {
    }

    public final void setAmbientOffloadEnabled(boolean enabled) {
    }

    public final boolean isAmbient() {
        return false;
    }

    public void dump(String prefix, FileDescriptor fd, PrintWriter writer, String[] args) {
    }

    public abstract static class AmbientCallback {
        public void onEnterAmbient(Bundle ambientDetails) {
        }

        public void onUpdateAmbient() {
        }

        public void onExitAmbient() {
        }

        public void onInvalidateAmbientOffload() {
        }
    }
}
