using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

namespace KnuddelsHotkeys.Tests;

/// <summary>
/// Hilfen der Abnahme- und Installer-Tests: dotnet im Bereichsordner aufrufen, Tabellen der MSI schreibgeschützt lesen,
/// administrative Abbildung (msiexec /a) ohne Installation und Prüfstände unter build/quickkeys/ entfernen.
/// </summary>
internal static class Abnahme
{
    public static string Repository
    {
        get
        {
            for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory != null; directory = directory.Parent)
                if (File.Exists(Path.Combine(directory.FullName, "agent-rules.json"))) return directory.FullName;
            throw new InvalidOperationException("Repository-Stamm mit agent-rules.json nicht gefunden.");
        }
    }

    /// <summary>Baut die MSI im Bereichsordner.</summary>
    public static void Build(string area, string project, string output) =>
        Dotnet(area, "Die MSI konnte nicht erstellt werden.", "build", project, "-c", "Release", "--no-incremental", "--nologo", "-o", output);

    /// <summary>Ruft dotnet im Bereichsordner (dessen global.json legt das SDK fest) ohne MSBuild-Umgebung des Testlaufs auf.</summary>
    public static void Dotnet(string area, string failure, params string[] arguments)
    {
        var start = new ProcessStartInfo("dotnet") { WorkingDirectory = area, UseShellExecute = false };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        foreach (var key in start.Environment.Keys.Where(key => key.StartsWith("MSBuild", StringComparison.OrdinalIgnoreCase)).ToList()) start.Environment.Remove(key);
        using var process = Process.Start(start)!;
        Assert.True(process.WaitForExit(TimeSpan.FromMinutes(10)), "Der dotnet-Aufruf überschreitet das Zeitlimit.");
        Assert.True(process.ExitCode == 0, failure);
    }

    /// <summary>Entpackt die MSI per administrativer Abbildung; dabei wird nichts installiert oder registriert.</summary>
    public static void AdministrativeAbbildung(string msi, string target)
    {
        var log = target + ".log";
        var start = new ProcessStartInfo("msiexec.exe", $"/a \"{msi}\" /qn TARGETDIR=\"{target}\" /l*v \"{log}\"") { UseShellExecute = false };
        using var process = Process.Start(start)!;
        Assert.True(process.WaitForExit(TimeSpan.FromMinutes(5)), "Die administrative Abbildung überschreitet das Zeitlimit.");
        Assert.True(process.ExitCode == 0, $"Administrative Abbildung der MSI fehlgeschlagen (msiexec {process.ExitCode}).");
    }

    /// <summary>Startet die entpackte EXE ohne Fenster; die Single-File-Laufzeit entpackt sich nur unter dem Prüfstand.</summary>
    public static int Starte(string exe, string runtime, params string[] arguments)
    {
        var start = new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        start.Environment["DOTNET_BUNDLE_EXTRACT_BASE_DIR"] = runtime;
        using var process = Process.Start(start)!;
        if (!process.WaitForExit(TimeSpan.FromSeconds(60)))
        {
            process.Kill(true);
            process.WaitForExit();
            Assert.Fail("Zeitlimit der entpackten EXE überschritten.");
        }
        return process.ExitCode;
    }

    public static string Hash(string path) => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path)));

    /// <summary>Löscht einen eigenen Prüfstand; ein gerade beendeter Kindprozess kann Handles noch kurz halten.</summary>
    public static void Entferne(string path)
    {
        for (var attempt = 1; Directory.Exists(path); attempt++)
        {
            try { Directory.Delete(path, true); }
            catch (Exception error) when (attempt < 5 && error is IOException or UnauthorizedAccessException) { Thread.Sleep(2000); }
        }
    }
}

/// <summary>Liest Tabellen einer MSI-Datenbank schreibgeschützt über msi.dll.</summary>
internal static class MsiDatenbank
{
    private const uint Erfolg = 0, KeineWeiterenZeilen = 259, MehrDaten = 234;

    public static List<string[]> Abfrage(string msi, string sql)
    {
        Pruefe(MsiOpenDatabase(msi, IntPtr.Zero, out var database), "MSI-Datenbank öffnen");
        try
        {
            Pruefe(MsiDatabaseOpenView(database, sql, out var view), sql);
            try
            {
                Pruefe(MsiViewExecute(view, IntPtr.Zero), sql);
                var rows = new List<string[]>();
                while (true)
                {
                    var result = MsiViewFetch(view, out var record);
                    if (result == KeineWeiterenZeilen) return rows;
                    Pruefe(result, sql);
                    try
                    {
                        var count = MsiRecordGetFieldCount(record);
                        var row = new string[count];
                        for (uint field = 1; field <= count; field++) row[field - 1] = Feld(record, field);
                        rows.Add(row);
                    }
                    finally { MsiCloseHandle(record); }
                }
            }
            finally { MsiCloseHandle(view); }
        }
        finally { MsiCloseHandle(database); }
    }

    public static string Eigenschaft(string msi, string name) =>
        Abfrage(msi, $"SELECT `Value` FROM `Property` WHERE `Property`='{name}'").SingleOrDefault()?[0] ?? "";

    private static string Feld(IntPtr record, uint field)
    {
        uint length = 256;
        var buffer = new StringBuilder((int)length);
        var result = MsiRecordGetString(record, field, buffer, ref length);
        if (result == MehrDaten)
        {
            buffer = new StringBuilder((int)++length);
            result = MsiRecordGetString(record, field, buffer, ref length);
        }
        Pruefe(result, "Feld lesen");
        return buffer.ToString();
    }

    private static void Pruefe(uint result, string step)
    {
        if (result != Erfolg) throw new InvalidOperationException($"MSI-Zugriff fehlgeschlagen ({step}): {result}.");
    }

    [DllImport("msi.dll", CharSet = CharSet.Unicode)]
    private static extern uint MsiOpenDatabase(string path, IntPtr persist, out IntPtr database);

    [DllImport("msi.dll", CharSet = CharSet.Unicode)]
    private static extern uint MsiDatabaseOpenView(IntPtr database, string query, out IntPtr view);

    [DllImport("msi.dll")]
    private static extern uint MsiViewExecute(IntPtr view, IntPtr record);

    [DllImport("msi.dll")]
    private static extern uint MsiViewFetch(IntPtr view, out IntPtr record);

    [DllImport("msi.dll")]
    private static extern uint MsiRecordGetFieldCount(IntPtr record);

    [DllImport("msi.dll", CharSet = CharSet.Unicode)]
    private static extern uint MsiRecordGetString(IntPtr record, uint field, StringBuilder value, ref uint length);

    [DllImport("msi.dll")]
    private static extern uint MsiCloseHandle(IntPtr handle);
}
