using System.IO;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundlagen = "Grundlagen";
    public const string Grundtest = "Grundtest";
    public const string Rechte = "Funktion:rechte";
    public const string Profilzuordnung = "Funktion:profilzuordnung";
    public const string DjZugaenge = "Funktion:dj-zugaenge";
    public const string Anmeldung = "Funktion:anmeldung";
    public const string Sitzung = "Funktion:sitzung";
    public const string Clientverbindung = "Funktion:clientverbindung";
}

/// <summary>Repository-Stamm, Bereichswurzel und eigene temporäre Ordner unter build/verwaltung/tests/.</summary>
internal static class Testumgebung
{
    public static readonly string RepositoryRoot = FindRepositoryRoot();
    public static string AreaRoot => Path.Combine(RepositoryRoot, "project", "verwaltung");

    /// <summary>Legt einen leeren, eindeutigen Arbeitsordner an; der Aufrufer löscht ihn mit <see cref="Remove"/>.</summary>
    public static string NewWorkDirectory(string name)
    {
        var path = Path.Combine(RepositoryRoot, "build", "verwaltung", "tests", name + "-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(path);
        return path;
    }

    public static void Remove(string path) { if (Directory.Exists(path)) Directory.Delete(path, true); }

    /// <summary>Startet PowerShell 7 ohne Profil mit den angegebenen Argumenten und liefert Exitcode und Ausgabe.</summary>
    public static (int ExitCode, string Output) Pwsh(params string[] arguments)
    {
        var start = new System.Diagnostics.ProcessStartInfo("pwsh") { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
        start.ArgumentList.Add("-NoProfile");
        start.ArgumentList.Add("-NonInteractive");
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        using var process = System.Diagnostics.Process.Start(start)!;
        var error = process.StandardError.ReadToEndAsync();
        var output = process.StandardOutput.ReadToEnd();
        if (!process.WaitForExit(60_000)) { process.Kill(true); throw new TimeoutException("PowerShell hat nicht innerhalb einer Minute geantwortet."); }
        return (process.ExitCode, output + error.GetAwaiter().GetResult());
    }

    static string FindRepositoryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "agent-rules.json")) && Directory.Exists(Path.Combine(directory.FullName, "project", "verwaltung")))
                return directory.FullName;
        throw new InvalidOperationException("Der Repository-Stamm wurde nicht gefunden.");
    }
}
