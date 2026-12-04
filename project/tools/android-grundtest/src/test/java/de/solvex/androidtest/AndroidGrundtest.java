package de.solvex.androidtest;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.ServiceLoader;

import android.app.Activity;
import android.content.ContentProvider;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.os.Looper;

import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.core.app.ApplicationProvider;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;

/**
 * Gemeinsamer Grundtest (Stufe 2) jeder Android-App des Repositorys: starten,
 * die Kernaktion der App einmal ausführen, Ergebnis prüfen, neu starten und
 * das Ergebnis erneut prüfen. Jedes App-Modul bindet ihn über
 * project/gradle/android-grundtest.gradle ein und liefert nur seine Kernaktion.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public final class AndroidGrundtest {
    @Test
    public void appFuehrtKernaktionAusUndBehaeltErgebnisNachNeustart() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        anbieterStarten(context);
        Kernaktion kernaktion = kernaktionLaden();
        Intent start = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        assertNotNull("Die App besitzt keine Startaktivität.", start);

        try (ActivityScenario<Activity> app = ActivityScenario.launch(start)) {
            assertEquals(Lifecycle.State.RESUMED, app.getState());
            ausfuehren(app, kernaktion::ausfuehren);
            ausfuehren(app, kernaktion::pruefen);
            app.recreate();
            assertEquals(Lifecycle.State.RESUMED, app.getState());
            ausfuehren(app, kernaktion::pruefen);
        }
    }

    private interface Schritt {
        void auf(Activity app) throws Exception;
    }

    private static void ausfuehren(ActivityScenario<Activity> app, Schritt schritt) {
        app.onActivity(activity -> {
            try {
                schritt.auf(activity);
            } catch (RuntimeException | Error fehler) {
                throw fehler;
            } catch (Exception fehler) {
                throw new AssertionError(fehler);
            }
        });
        Shadows.shadowOf(Looper.getMainLooper()).idle();
    }

    private static Kernaktion kernaktionLaden() {
        List<Kernaktion> gefunden = new ArrayList<>();
        ServiceLoader.load(Kernaktion.class).forEach(gefunden::add);
        assertEquals("Die App muss genau eine Kernaktion für den Grundtest anmelden.", 1, gefunden.size());
        return gefunden.get(0);
    }

    /**
     * Robolectric startet die ContentProvider des Manifests nicht. Über sie
     * initialisieren sich beim echten Start etwa Firebase und WorkManager;
     * der Grundtest startet sie deshalb in derselben Reihenfolge selbst.
     */
    private static void anbieterStarten(Context context) throws Exception {
        PackageInfo paket = context.getPackageManager()
                .getPackageInfo(context.getPackageName(), PackageManager.GET_PROVIDERS);
        if (paket.providers == null) {
            return;
        }
        List<ProviderInfo> anbieter = new ArrayList<>(Arrays.asList(paket.providers));
        anbieter.sort(Comparator.comparingInt((ProviderInfo info) -> info.initOrder).reversed());
        for (ProviderInfo info : anbieter) {
            Class<? extends ContentProvider> klasse =
                    Class.forName(info.name).asSubclass(ContentProvider.class);
            Robolectric.buildContentProvider(klasse).create(info);
        }
    }
}
