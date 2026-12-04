using System.Security.Cryptography;
using System.Text;
using System.Windows;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool;

public partial class App : System.Windows.Application
{
    private Mutex? instance;
    private EventWaitHandle? activate;
    private RegisteredWaitHandle? activationListener;
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        if (e.Args.Contains("--native-selftest"))
        {
            try { DesktopIntegration.SelfTest(); Shutdown(0); }
            catch (Exception error) { Console.Error.WriteLine("Windows-Integrationsprüfung fehlgeschlagen: " + error.Message); Shutdown(1); }
            return;
        }
        if (e.Args.Length == 3 && e.Args[0] == "--configure-autostart")
        {
            // Nur vom MSI-Setup aufgerufen (als SYSTEM, ohne Fenster); ein Fehler bricht die Installation nicht ab.
            try
            {
                AutostartTask.Configure(AutostartTask.ParseMode(e.Args[1]), e.Args[2], Environment.ProcessPath ?? throw new InvalidOperationException("Programmpfad unbekannt."));
                Shutdown(0);
            }
            catch (Exception error) { Console.Error.WriteLine("Anmeldestart konnte nicht eingerichtet werden: " + error.Message); Shutdown(1); }
            return;
        }
        var args = e.Args.ToList();
        var dataIndex = args.IndexOf("--data-dir");
        if (dataIndex >= 0 && dataIndex + 1 >= args.Count) { Shutdown(2); return; }
        var store = dataIndex >= 0 ? new KnowledgeStore(args[dataIndex + 1]) : KnowledgeStore.ForCurrentUser();
        var identity = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(store.FilePath.ToUpperInvariant())))[..24];
        var name = "Local\\" + AppIdentity.Id + "-" + identity;
        instance = new Mutex(true, name + "-instance", out var first);
        if (!first)
        {
            if (!args.Contains("--hidden"))
            {
                for (var attempt = 0; attempt < 5; attempt++)
                {
                    if (EventWaitHandle.TryOpenExisting(name + "-activate", out var existing)) { using (existing) existing.Set(); break; }
                    Thread.Sleep(100);
                }
            }
            instance.Dispose(); instance = null; Shutdown(); return;
        }
        activate = new(false, EventResetMode.AutoReset, name + "-activate");
        var window = new MainWindow(store, !args.Contains("--no-tray"), !args.Contains("--no-hotkey"), args.Contains("--hidden"));
        MainWindow = window;
        activationListener = ThreadPool.RegisterWaitForSingleObject(activate, (_, _) =>
        {
            if (!Dispatcher.HasShutdownStarted) Dispatcher.BeginInvoke(window.ShowAndFocus);
        }, null, Timeout.Infinite, executeOnlyOnce: false);
        window.Show();
    }
    protected override void OnExit(ExitEventArgs e)
    {
        activationListener?.Unregister(null); activate?.Dispose();
        if (instance is not null) { instance.ReleaseMutex(); instance.Dispose(); }
        base.OnExit(e);
    }
}
