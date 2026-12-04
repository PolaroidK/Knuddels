using System.Windows;
using System.Windows.Documents;
using System.Windows.Threading;
using Xunit.Sdk;

// Alle WPF-Objekte entstehen auf einem einzigen STA-Thread; die Tests laufen deshalb nacheinander.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace KCodeStudio.Tests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundlagen = "Grundlagen";
    public const string Grundtest = "Grundtest";
    public const string Serialisierung = "Funktion:serialisierung";
    public const string Oberflaeche = "Funktion:oberflaeche";
    public const string Abnahme = "Abnahme";
}

/// <summary>
/// Ein einziger STA-Thread mit laufendem Dispatcher für alle WPF-Objekte eines Testlaufs. Es wird kein Fenster
/// angezeigt, keine Zwischenablage gelesen und keine Knuddels-Verbindung aufgebaut.
/// </summary>
internal static class WpfThread
{
    private static readonly Lazy<Dispatcher> Dispatcher = new(Start);

    /// <summary>
    /// Führt die Prüfung auf dem WPF-Thread aus. Fehler werden dort abgefangen und hier erneut ausgelöst, damit sie
    /// nicht in die Ausnahmebehandlung des Dispatchers geraten und den Thread anhalten.
    /// </summary>
    public static void Run(Action action)
    {
        Exception? failure = null;
        Dispatcher.Value.Invoke(() =>
        {
            try { action(); }
            catch (Exception error) { failure = error; }
        });
        if (failure is not null) System.Runtime.ExceptionServices.ExceptionDispatchInfo.Throw(failure);
    }

    private static Dispatcher Start()
    {
        var ready = new TaskCompletionSource<Dispatcher>();
        var thread = new Thread(() =>
        {
            ready.SetResult(System.Windows.Threading.Dispatcher.CurrentDispatcher);
            System.Windows.Threading.Dispatcher.Run();
        }) { IsBackground = true, Name = "WPF-Testthread" };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return ready.Task.GetAwaiter().GetResult();
    }
}

/// <summary>Synthetische Dokumente, Zielprofile und Vergleiche mit sprechender Fehlermeldung.</summary>
internal static class KCode
{
    public static TargetProfile Profil(string name) => TargetProfile.All.Single(target => target.Name == name);

    public static TargetProfile Thema => Profil("MyChannel-Thema");

    public static TargetProfile Zusatzinfo => Profil("Channelinfo / Zusatzinfo");

    public static FlowDocument Document(params string[] paragraphs)
    {
        var document = new FlowDocument();
        foreach (var text in paragraphs)
            document.Blocks.Add(new Paragraph(Run(text)) { TextAlignment = TextAlignment.Left });
        return document;
    }

    public static Run Run(string text) => new(text) { Tag = KCodeSerializer.FormatState.Default.ToTag() };

    public static void Equal<T>(T expected, T actual, string label)
    {
        if (!Equals(expected, actual)) throw new XunitException($"{label}: erwartet {expected}, erhalten {actual}");
    }
}
