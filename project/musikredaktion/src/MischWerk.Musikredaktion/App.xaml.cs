using System.IO;
using System.Windows;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

using Application = System.Windows.Application;

namespace MischWerk.Musikredaktion;

public partial class App : Application
{
    private TrayService? _tray;
    private bool _allowClose;
    private bool _startInTray;
    private bool _startFullLibraryReview;
    private SingleInstanceService? _instance;
    private FirebaseOptions? _activeOptions;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        if (e.Args.FirstOrDefault() == "--installationspruefung")
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown;
            Shutdown(e.Args.Length >= 2
                ? await InstallationCheck.RunAsync(e.Args[1], e.Args.Contains("--vorschaupaket")) : 2);
            return;
        }
        _startInTray = e.Args.Any(argument => argument.Equals("--tray", StringComparison.OrdinalIgnoreCase));
        _startFullLibraryReview = e.Args.Any(argument => argument.Equals("--bibliothek-neu-pruefen", StringComparison.OrdinalIgnoreCase));

        if (e.Args.Any(argument => argument.Equals("--vorschau", StringComparison.OrdinalIgnoreCase)))
        {
            OpenMainWindow(profile: null, session: null, localPreview: true);
            return;
        }

        _instance = new SingleInstanceService(legacyInstanceName: LegacyIdentityMigration.LegacyInstanceName);
        if (!_instance.TryStart(() => Dispatcher.BeginInvoke(() =>
        {
            _startInTray = false;
            if (MainWindow is not { } window) return;
            window.Show();
            if (window.WindowState == WindowState.Minimized) window.WindowState = WindowState.Normal;
            window.Activate();
        })))
        {
            Shutdown();
            return;
        }
        // Erst nach erhaltener Prozesssperre: Daten und Einstellungen der bisherigen Kennung übernehmen.
        LegacyIdentityMigration.Run();
        SessionEnding += (_, _) => _allowClose = true;

        FirebaseOptions? options;
        try
        {
            options = FirebaseOptions.LoadIfPresent();
        }
        catch (Exception ex) when (ex is IOException or System.Text.Json.JsonException)
        {
            new NoticeWindow("Firebase-Konfiguration", ex.Message).ShowDialog();
            options = null;
        }

        if (options is null)
        {
            OpenMainWindow(profile: null, session: null, localPreview: true);
            return;
        }

        using var identityClient = new FirebaseIdentityClient(options);
        string? restoreMessage = null;
        try
        {
            if (await identityClient.RestoreSessionAsync() is { } restored)
            {
                OpenMainWindow(restored.Profile, restored.Session, localPreview: false, options);
                return;
            }
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or System.Net.Http.HttpRequestException
            or System.Text.Json.JsonException or OperationCanceledException)
        {
            restoreMessage = "Die Anmeldung konnte gerade nicht automatisch geladen werden. Du kannst dich erneut anmelden. " + ex.Message;
        }
        ShowLogin(options, restoreMessage);
    }

    internal virtual void SignOut(Window currentWindow)
    {
        // Nur ausdrückliches Abmelden entfernt die gespeicherte Sitzung.
        ShutdownMode = ShutdownMode.OnExplicitShutdown;
        _allowClose = true;
        currentWindow.Close();
        _allowClose = false;
        _tray?.Dispose();
        _tray = null;
        _startInTray = false;
        FirebaseSessionStore.Default.Clear();
        var options = _activeOptions;
        if (options is null) { Shutdown(); return; }
        ShowLogin(options);
    }

    private void ShowLogin(FirebaseOptions options, string? message = null)
    {
        _activeOptions = options;
        using var identityClient = new FirebaseIdentityClient(options);
        var loginWindow = new LoginWindow(identityClient, message);
        MainWindow = loginWindow;
        if (loginWindow.ShowDialog() != true)
        {
            Shutdown();
            return;
        }

        if (loginWindow.OpenLocalPreview)
        {
            OpenMainWindow(profile: null, session: null, localPreview: true);
            return;
        }

        if (loginWindow.Profile is null || loginWindow.Session is null)
        {
            Shutdown();
            return;
        }

        OpenMainWindow(loginWindow.Profile, loginWindow.Session, localPreview: false, options);
    }

    private void OpenMainWindow(Models.UserProfile? profile, FirebaseSession? session, bool localPreview, FirebaseOptions? options = null)
    {
        if (!localPreview) _activeOptions = options;
        var mainWindow = localPreview
            ? new MainWindow()
            : new MainWindow(profile!, session!, options!);
        MainWindow = mainWindow;
        mainWindow.StartFullLibraryReview = _startFullLibraryReview && !localPreview;
        mainWindow.AutomaticUnification = !localPreview;
        _startFullLibraryReview = false;
        ShutdownMode = ShutdownMode.OnExplicitShutdown;
        mainWindow.Closing += (_, args) =>
        {
            if (_allowClose || _tray is null) return;
            args.Cancel = true;
            mainWindow.Hide();
        };
        _tray = new TrayService(() =>
        {
            mainWindow.Show();
            if (mainWindow.WindowState == WindowState.Minimized) mainWindow.WindowState = WindowState.Normal;
            mainWindow.Activate();
        }, () =>
        {
            _allowClose = true;
            Shutdown();
        }, configureAutostart: !localPreview);
        mainWindow.Show();
        if (_startInTray) mainWindow.Hide();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _tray?.Dispose();
        _instance?.Dispose();
        base.OnExit(e);
    }
}
