package de.solvex.androidtest;

import android.app.Activity;

/**
 * Kernaktion einer App für den gemeinsamen Grundtest.
 *
 * Jedes App-Modul liefert genau eine Umsetzung und meldet sie in
 * src/test/resources/META-INF/services/de.solvex.androidtest.Kernaktion an.
 * Die Kernaktion arbeitet ohne Netzwerk und ohne echte Gegenstellen.
 */
public interface Kernaktion {
    /** Führt die Kernaktion in der gestarteten App einmal aus. */
    void ausfuehren(Activity app) throws Exception;

    /** Prüft das Ergebnis; läuft nach der Aktion und erneut nach dem Neustart. */
    void pruefen(Activity app) throws Exception;
}
