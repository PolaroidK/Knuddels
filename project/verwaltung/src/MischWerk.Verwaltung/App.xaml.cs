using System.Windows;
using MischWerk.Verwaltung.Views;

namespace MischWerk.Verwaltung;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        if (e.Args.Contains("--check-installation", StringComparer.Ordinal))
        {
            try
            {
                var bundled = System.IO.Path.Combine(AppContext.BaseDirectory, "Einrichtung", "firebase-client.json");
                if (System.IO.File.Exists(bundled)) _ = Core.Services.FirebaseOptions.ReadConfiguration(bundled);
                var check = new LoginWindow();
                var content = (FrameworkElement)check.Content;
                content.Measure(new Size(460, double.PositiveInfinity));
                content.Arrange(new Rect(new Size(460, content.DesiredSize.Height))); content.UpdateLayout();
                if (check.Icon is null || content.ActualWidth < 1) throw new InvalidOperationException();
                check.Close(); Shutdown(0);
            }
            catch (Exception) { Shutdown(1); }
            return;
        }
        // Datenordner der Kennung bis Version 1.1 übernehmen, bevor die lokale Konfiguration gelesen wird.
        Core.Services.ProductIdentity.MigrateLegacyData();
        OpenLogin();
    }
    void OpenLogin()
    {
        var login = new LoginWindow();
        MainWindow = login;
        if (login.ShowDialog() != true || login.Session is not { } session) { Shutdown(); return; }
        var window = new MainWindow(session, session, login.SignedInEmail);
        MainWindow = window;
        window.Closed += (_, _) => { if (window.LoggedOut) Dispatcher.BeginInvoke(OpenLogin); else Shutdown(); };
        window.Show();
    }
}
