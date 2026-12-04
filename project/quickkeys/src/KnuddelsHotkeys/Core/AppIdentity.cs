namespace KnuddelsHotkeys.Core;

/// <summary>
/// Technische Kennung im gemeinsamen Kennungsraum de.solvex.&lt;name&gt;: Instanzsperre, Weckkanal, Autostart-Wert,
/// Anmeldeaufgabe und Programmdatenordner. Anzeigename bleibt „Knuddels QuickKeys“; die Installer-AppId bleibt fest.
/// </summary>
public static class AppIdentity
{
    public const string Id = "de.solvex.quickkeys";

    /// <summary>Bis Version 1.0 verwendete Namen; sie werden beim ersten Start übernommen und danach entfernt.</summary>
    public const string LegacyDataDirectoryName = "KnuddelsHotkeys";
    public const string LegacyMutexName = @"Local\KnuddelsHotkeys.SingleInstance";
    public const string LegacyPipeName = "KnuddelsHotkeys.ShowWindow";
    public static readonly IReadOnlyList<string> LegacyAutostartNames = ["KnuddelsQuickKeys", "KnuddelsHotkeys"];

    public const string MutexName = "Local\\" + Id + ".SingleInstance";
    public const string PipeName = Id + ".ShowWindow";
}
