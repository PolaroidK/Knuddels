using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Zeitgeber des Musikabgleichs; die Oberfläche liefert einen Dispatcher-Zeitgeber,
// Prüfungen können eigene Zeitgeber einsetzen.
internal interface IMusicSyncTimer
{
    TimeSpan Interval { get; set; }
    bool IsEnabled { get; }
    event EventHandler? Tick;
    void Start();
    void Stop();
}

// Was der Abgleichskoordinator vom Fenster benötigt: Ordnerzustand, laufende
// Werkzeuge und die Übernahme fertiger Ergebnisse in die Ansichten.
internal interface IMusicSyncHost
{
    bool IsClosed { get; }
    bool IsChangingFolder { get; }
    /// <summary>Aufbereitung oder Musikschnitt bearbeiten gerade Dateien.</summary>
    bool IsToolBusy { get; }
    MusicFolderSettings FolderSettings { get; }
    /// <summary>Gespeicherte Umbenennungszuordnung ist fehlgeschlagen; der Abgleich bleibt angehalten.</summary>
    string RenameFailure { get; }
    /// <summary>Prüft den Musikordner und zeigt bei Bedarf den Ladefehler an.</summary>
    bool EnsureUsableMusicFolder();
    int EntryCount { get; }
    void ReplaceCatalog(IReadOnlyList<MusicEntry> entries);
    void UpsertEntry(MusicEntry entry);
    Task RefreshLibraryReviewInventoryAsync(IReadOnlySet<string>? changedPaths);
    /// <summary>Aufbereitung und Ramp nach einem Abgleich auf den neuen Stand bringen.</summary>
    Task RefreshToolsAfterSyncAsync();
    void ApplySyncResult(SharedMusicSyncResult result, IReadOnlySet<string>? requestedDownloadIds);
    void ShowNotice(string title, string message);
    /// <summary>Bedienbarkeit von Ordnerwahl, Synchronisieren und Downloadauswahl neu bestimmen.</summary>
    void RefreshAvailability();
}

/// <summary>Statusanzeige im Kopf- und Fußbereich; <c>null</c> lässt den bisherigen Text stehen.</summary>
internal sealed record MusicSyncStatus(string? Badge, string? Footer);
