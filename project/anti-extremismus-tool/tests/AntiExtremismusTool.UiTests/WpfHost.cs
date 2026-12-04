using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using AntiExtremismusTool.Core;

[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace AntiExtremismusTool.UiTests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundtest = "Grundtest";
    public const string Oberflaeche = "Funktion:oberflaeche";
    public const string Autostart = "Funktion:autostart";
}

/// <summary>
/// Eine einzige WPF-Anwendung mit dem echten Designsystem auf einem eigenen STA-Thread für alle Oberflächentests.
/// Kein Fenster wird gezeigt; Infobereich, Hotkey und Autostart bleiben unberührt.
/// </summary>
internal static class WpfHost
{
    private static readonly Lazy<Dispatcher> dispatcher = new(Start);

    public static void Run(Action action) => dispatcher.Value.Invoke(action);

    private static Dispatcher Start()
    {
        var ready = new TaskCompletionSource<Dispatcher>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                var app = new App();
                app.InitializeComponent();
                app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
                ready.SetResult(Dispatcher.CurrentDispatcher);
            }
            catch (Exception error) { ready.SetException(error); return; }
            Dispatcher.Run();
        }) { IsBackground = true, Name = "WPF-Testhost" };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return ready.Task.GetAwaiter().GetResult();
    }
}

/// <summary>
/// Echtes Hauptfenster mit eigenem Wissensordner unter build/anti-extremismus-tool/ui-component-tests/; das Fenster wird
/// nur gemessen und angeordnet, nicht gezeigt. Dispose schließt es und löscht den Ordner direkt.
/// </summary>
internal sealed class Ansicht : IDisposable
{
    private static readonly string Parent = Path.Combine(Aet.Testing.TestPaths.BuildRoot, "ui-component-tests");

    public Ansicht(string? directory = null)
    {
        Directory = directory ?? Path.Combine(Parent, Guid.NewGuid().ToString("N"));
        Store = new KnowledgeStore(Directory);
        Window = new MainWindow(Store, useTray: false, useHotkey: false, hidden: false);
        var content = (FrameworkElement)Window.Content;
        content.Measure(new Size(1230, 900));
        content.Arrange(new Rect(0, 0, 1230, 900));
        content.UpdateLayout();
    }

    public string Directory { get; }
    public KnowledgeStore Store { get; }
    public MainWindow Window { get; }

    public T Control<T>(string name) where T : class => Window.FindName(name) as T ?? throw new InvalidOperationException("Bedienelement fehlt: " + name);

    public void Click(string name) => Control<Button>(name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));

    public string Text(string name) => Control<TextBlock>(name).Text;

    public void Analyze(string text)
    {
        Control<TextBox>("Input").Text = text;
        Click("AnalyzeButton");
        WaitFor(() => Control<Button>("AnalyzeButton").IsEnabled);
    }

    public void FillRule(string trigger = "Bedienmarker")
    {
        Control<TextBox>("RuleTrigger").Text = trigger;
        Control<TextBox>("RuleTitle").Text = "Synthetische Bedienregel";
        Control<TextBox>("RuleTerm").Text = "Bedientest";
        Control<TextBox>("RuleGuide").Text = "Nur ein synthetischer Prüffall.";
    }

    /// <summary>Speichert über den echten Editor eine eigene Regel der Stufe Abgrenzung.</summary>
    public void SaveRule()
    {
        Click("AddButton");
        FillRule();
        Control<ComboBox>("RuleLevel").SelectedIndex = 2;
        Click("SaveRuleButton");
    }

    /// <summary>Schließt nur das Fenster; der Wissensordner bleibt für eine neue Ansicht erhalten.</summary>
    public void CloseWindow() => Window.Close();

    public void Dispose()
    {
        Window.Close();
        if (!Path.GetFullPath(Directory).StartsWith(Parent + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new IOException("Ungültiger Testpfad.");
        if (System.IO.Directory.Exists(Directory)) Aet.Testing.TestCleanup.Delete(Directory, Parent);
    }

    private static void WaitFor(Func<bool> done)
    {
        var frame = new DispatcherFrame();
        var started = DateTime.UtcNow;
        var timer = new DispatcherTimer(DispatcherPriority.Background) { Interval = TimeSpan.FromMilliseconds(10) };
        timer.Tick += (_, _) => { if (done() || DateTime.UtcNow - started > TimeSpan.FromSeconds(15)) frame.Continue = false; };
        timer.Start();
        Dispatcher.PushFrame(frame);
        timer.Stop();
        if (!done()) throw new TimeoutException("Die UI-Prüfung wurde nicht rechtzeitig abgeschlossen.");
    }
}
