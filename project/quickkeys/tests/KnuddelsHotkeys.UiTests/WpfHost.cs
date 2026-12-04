using System.Windows;
using System.Windows.Threading;

// Alle Oberflächentests teilen eine WPF-Anwendung auf einem STA-Thread und laufen nacheinander.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace KnuddelsHotkeys.UiTests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundtest = "Grundtest";
    public const string Oberflaeche = "Funktion:oberflaeche";
}

/// <summary>
/// Genau eine Instanz der echten <see cref="App"/> mit ihren Ressourcen auf einem eigenen STA-Thread. Die Anwendung
/// wird nie gestartet: kein Fenster, keine DesktopSession, keine Hotkeys, keine Elevation und keine Nutzerdaten.
/// </summary>
internal static class WpfHost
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
            try
            {
                // Geschlossene Prüffenster dürfen die gemeinsame Anwendung nicht beenden.
                var app = new App { ShutdownMode = ShutdownMode.OnExplicitShutdown };
                app.InitializeComponent();
                ready.SetResult(System.Windows.Threading.Dispatcher.CurrentDispatcher);
            }
            catch (Exception error) { ready.SetException(error); return; }
            System.Windows.Threading.Dispatcher.Run();
        }) { IsBackground = true, Name = "WPF-Testhost" };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return ready.Task.GetAwaiter().GetResult();
    }
}
