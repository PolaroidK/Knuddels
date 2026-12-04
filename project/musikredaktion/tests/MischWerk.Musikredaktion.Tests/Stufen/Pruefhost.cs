using System.Diagnostics;
using System.IO;
using System.Runtime.ExceptionServices;
using System.Text;

// Die Prüfungen teilen statischen Zustand (Prüfverzeichnis, Datenwurzel) und echte WPF-Fenster; sie laufen nacheinander.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace MischWerk.Musikredaktion.Tests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundlagen = "Grundlagen";
    public const string Grundtest = "Grundtest";
    public const string Download = "Funktion:download";
    public const string Aufbereitung = "Funktion:aufbereitung";
    public const string Ramp = "Funktion:ramp";
    public const string Schnitt = "Funktion:schnitt";
    public const string GemeinsameMusik = "Funktion:gemeinsame-musik";
    public const string Oberflaeche = "Funktion:oberflaeche";
    public const string Abnahme = "Abnahme";
}

/// <summary>
/// Führt eine Prüfung des Prüfprogramms aus. Prüfungen ohne eigene WPF-Anwendung laufen im Testprozess auf einem
/// eigenen STA-Thread in einem eigenen isolierten Prüfverzeichnis unter build/musikredaktion. WPF-Prüfgruppen
/// starten die Test-EXE mit ihrem Schalter in einem Kindprozess, weil WPF nur eine Application je Prozess
/// erlaubt und die Abnahme einen eigenen, nie eingeblendeten Windows-Desktop für ihren Thread benötigt.
/// </summary>
internal static class Pruefhost
{
    // Jede Prüfung erhält ein eigenes leeres Prüfverzeichnis, damit Dateien anderer Prüfungen sie nicht beeinflussen.
    public static void Ausfuehren(Func<Task> pruefung) => AufStaThread(() => { global::Program.PrepareRoot(); pruefung().GetAwaiter().GetResult(); });

    public static void Ausfuehren(Action pruefung) => AufStaThread(() => { global::Program.PrepareRoot(); pruefung(); });

    static void AufStaThread(Action body)
    {
        ExceptionDispatchInfo? error = null;
        var thread = new Thread(() => { try { body(); } catch (Exception ex) { error = ExceptionDispatchInfo.Capture(ex); } });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start(); thread.Join();
        error?.Throw();
    }

    /// <summary>Startet die Test-EXE mit einem Schalter und verlangt Exitcode 0.</summary>
    public static void Eigenprozess(string schalter)
    {
        string exe = Path.ChangeExtension(typeof(Pruefhost).Assembly.Location, ".exe");
        var start = new ProcessStartInfo(exe, schalter)
        {
            RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        using var process = Process.Start(start)!;
        var output = new StringBuilder();
        process.OutputDataReceived += (_, e) => { if (e.Data is not null) lock (output) output.AppendLine(e.Data); };
        process.ErrorDataReceived += (_, e) => { if (e.Data is not null) lock (output) output.AppendLine(e.Data); };
        process.BeginOutputReadLine(); process.BeginErrorReadLine();
        if (!process.WaitForExit(TimeSpan.FromMinutes(10))) { process.Kill(true); Assert.Fail($"{schalter} hat die Zeitgrenze von zehn Minuten überschritten.\n{output}"); }
        process.WaitForExit();
        Console.WriteLine(output.ToString());
        Assert.True(process.ExitCode == 0, $"{schalter} endete mit Exitcode {process.ExitCode}.\n{output}");
    }
}
