using System.Windows;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

public partial class App : System.Windows.Application
{
    private SingleInstanceService? _singleInstance;
    private readonly RestartService _restart = new();
    private bool _restartRequested;

    internal void RequestRestart()
    {
        _restartRequested = true;
        Shutdown();
    }

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        ShutdownMode = ShutdownMode.OnExplicitShutdown;
        if (e.Args.Length > 0 && e.Args[0] is "--self-test" or "--capture-preview" or "--capture-typing-preview")
        {
            var valid = (e.Args.Length == 1 && e.Args[0] == "--self-test") ||
                (e.Args.Length == 2 && e.Args[0] is "--capture-preview" or "--capture-typing-preview");
            Shutdown(valid ? PreviewCapture.Run(e.Args) : 2);
            return;
        }
        if (!new ElevationService().EnsureElevated(e.Args))
        {
            Shutdown();
            return;
        }
        _singleInstance = new SingleInstanceService();
        if (!_singleInstance.TryAcquire())
        {
            _singleInstance.SignalExisting();
            Shutdown();
            return;
        }

        var mainWindow = new MainWindow();
        MainWindow = mainWindow;
        _singleInstance.StartListening(() => mainWindow.Dispatcher.BeginInvoke(mainWindow.ShowFromTray));
        if (!e.Args.Contains("--tray", StringComparer.OrdinalIgnoreCase))
        {
            mainWindow.Show();
        }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _singleInstance?.Dispose();
        if (_restartRequested)
        {
            _restart.RestartCurrent();
        }
        base.OnExit(e);
    }
}
