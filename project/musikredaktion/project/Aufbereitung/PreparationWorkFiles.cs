namespace Aufbereitung;

// Auf demselben Datenträger wie die Quelle bleiben, damit der abschließende
// Austausch atomar erfolgt. Zwischenstände sind niemals abspielbare Titel.
internal sealed class PreparationWorkFiles : IDisposable
{
    internal string Working { get; }
    internal string Stage { get; }

    internal PreparationWorkFiles(string source)
    {
        string stem = Path.Combine(Path.GetDirectoryName(source)!, ".Aufbereitung-" + Guid.NewGuid().ToString("N"));
        Working = stem + ".mischwerk-tmp";
        Stage = stem + ".stage.mischwerk-tmp";
    }

    internal static void Delete(string path)
    {
        // Auch nach Abbruch auf kurz lesende Fremdprozesse warten. Ein einzelner
        // fehlgeschlagener Löschversuch darf keine Arbeitskopie zurücklassen.
        AtomicFileStore.RetrySharingViolation(path, () => File.Delete(path), CancellationToken.None);
    }

    public void Dispose()
    {
        // Die zweite Kopie auch dann bereinigen, wenn die erste dauerhaft
        // gesperrt ist. Ein verbleibender Fehler wird weiterhin gemeldet.
        try { Delete(Working); }
        finally { Delete(Stage); }
    }
}
