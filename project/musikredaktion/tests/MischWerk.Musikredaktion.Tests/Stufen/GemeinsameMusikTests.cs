namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit gemeinsame-musik: Abgleich, Übertragung, Rechte, Löschung und Änderungsstream.</summary>
[Trait(Kategorie.Name, Kategorie.GemeinsameMusik)]
public sealed class GemeinsameMusikTests
{
    [Fact(DisplayName = "Das gemeinsame MP3-Prüfprotokoll bleibt unverändert")]
    public void Mp3Protokoll() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedMp3Protocol);

    [Fact(DisplayName = "Der Dateiaustausch schützt gelesene Quellen und belegte Ziele")]
    public void Dateiaustausch() => Pruefhost.Ausfuehren(global::Program.Faelle.MusicFileCommit);

    [Fact(DisplayName = "Gemeinsame Musik wird in beide Richtungen abgeglichen")]
    public void Abgleich() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedMusic);

    [Fact(DisplayName = "Ohne Änderung entstehen keine vollständigen Musikscans")]
    public void Inkrementell() => Pruefhost.Ausfuehren(global::Program.Faelle.IncrementalSync);

    [Fact(DisplayName = "Der Abgleich kommt mit möglichst wenigen Serverabfragen aus")]
    public void Katalogkosten() => Pruefhost.Ausfuehren(global::Program.Faelle.CatalogCost);

    [Fact(DisplayName = "Der Katalog hält nach dem Anfangsabgleich nur Kennungen und Versionsstempel zusätzlich")]
    public void Katalogspeicher() => Pruefhost.Ausfuehren(global::Program.Faelle.CatalogMemory);

    [Fact(DisplayName = "Titelkennung und Audioidentität bleiben bei neuen Fassungen erhalten")]
    public void Audioidentitaet() => Pruefhost.Ausfuehren(global::Program.Faelle.AudioIdentityTransition);

    [Fact(DisplayName = "Der lokale Bestand lässt sich ohne Datenverlust neu aufbauen")]
    public void Wiederaufbau() => Pruefhost.Ausfuehren(global::Program.Faelle.MusicRebuild);

    [Fact(DisplayName = "Neu hineinkopierte Dubletten werden erkannt, abweichende Fassungen bleiben erhalten")]
    public void Dubletten() => Pruefhost.Ausfuehren(global::Program.Faelle.MusicDuplicates);

    [Fact(DisplayName = "Bis zu drei parallele Übertragungen erzeugen weder Verlust noch doppelte Titel")]
    public void Uebertragungen() => Pruefhost.Ausfuehren(global::Program.Faelle.MusicTransfers);

    [Fact(DisplayName = "Prüfstand, Gain und Bestätigungen werden gemeinsam übertragen")]
    public void Qualitaet() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedQuality);

    [Fact(DisplayName = "Der Änderungsstream führt das lokale Replikat korrekt nach")]
    public void Replikat() => Pruefhost.Ausfuehren(global::Program.Faelle.RealtimeReplica);

    [Fact(DisplayName = "Getrennte Musikfreigaben bestimmen, was gemeinsam übernommen wird")]
    public void Zugriff() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedAccess);

    [Fact(DisplayName = "Ramp-Marken werden ohne Audioübertragung verteilt")]
    public void RampUebertragung() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedRampTransfer);

    [Fact(DisplayName = "Ohne Musikrecht bleibt dieselbe Bearbeitung lokal")]
    public void Rechteuebertragung() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedRightsTransfer);

    [Fact(DisplayName = "Die jüngere berechtigte Tagänderung ersetzt ältere")]
    public void Tags() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedTags);

    [Fact(DisplayName = "Der bestätigte Cloudstand aktualisiert veraltete lokale Angaben")]
    public void Bestandsaktualisierung() => Pruefhost.Ausfuehren(global::Program.Faelle.ExistingLibraryRefresh);

    [Fact(DisplayName = "Lokal entfernte gemeinsame Titel lassen sich ausdrücklich wiederherstellen")]
    public void Wiederherstellen() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedRestore);

    [Fact(DisplayName = "Löschungen der Bibliotheksleitung gelten für alle Konten, andere entfernen nur lokal")]
    public void Entfernen() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedRemoval);

    [Fact(DisplayName = "Pause, Wiederholung und gezielte Downloads des Abgleichs verhalten sich wie vorgesehen")]
    public void Verbesserungen() => Pruefhost.Ausfuehren(global::Program.Faelle.SharedSyncImprovements);

    [Fact(DisplayName = "Die Musikredaktion enthält keine Verwaltungsbereiche")]
    public void OhneVerwaltung() => Pruefhost.Eigenprozess("--musik-ohne-verwaltung");

    [Fact(DisplayName = "Der Änderungsstream bleibt 65 Sekunden ohne Änderung ruhig")]
    public void Ruhe() => Pruefhost.Eigenprozess("--realtime-idle");

    [Fact(DisplayName = "Wiederholungen nach Verbindungsfehlern enden nach Erfolg")]
    public void Wiederholungsfenster() => Pruefhost.Eigenprozess("--sync-retry-window");

    [Fact(DisplayName = "Der automatische Abgleich läuft im echten Hauptfenster")]
    public void Automatik() => Pruefhost.Eigenprozess("--music-automatic");

    [Fact(DisplayName = "Pause, Fortsetzen, Abbrechen und offene Titel sind im Hauptfenster bedienbar")]
    public void Steuerung() => Pruefhost.Eigenprozess("--sync-controls");
}
