namespace AntiExtremismusTool.Core;

/// <summary>
/// Technische Kennung im gemeinsamen Kennungsraum de.solvex.&lt;name&gt;: Instanzsperre, Aktivierungssignal,
/// Autostart-Aufgabe und Programmdatenordner unter %LOCALAPPDATA%. Anzeigename bleibt „AntiExtremismusTool (AET)“.
/// </summary>
public static class AppIdentity
{
    public const string Id = "de.solvex.antiextremismustool";

    /// <summary>Frühere Datenordner unter %LOCALAPPDATA%, in Vorrangreihenfolge (neuester zuerst).</summary>
    public static IReadOnlyList<string> LegacyDataFolders { get; } = ["AntiExtremismusTool", "AntiExtremisTool", "Knuddels-Aussage"];
}
