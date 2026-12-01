using System.Net.Http;
using System.IO;
using System.Windows;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Views;

public partial class LoginWindow : Window
{
    readonly CancellationTokenSource _lifetime = new();
    /// <summary>Die geprüfte Sitzung: geschützter Client und ihre Lesestände.</summary>
    public AdministrationSession? Session { get; private set; }
    public string SignedInEmail { get; private set; } = "";
    bool _closed;
    public LoginWindow() { InitializeComponent(); Loaded += (_, _) => EmailInput.Focus(); Closed += (_, _) => { _closed = true; _lifetime.Cancel(); PasswordInput.Clear(); }; }
    async void SignIn_Click(object sender, RoutedEventArgs e)
    {
        if (!SignInButton.IsEnabled) return;
        var email = EmailInput.Text.Trim();
        if (!System.Net.Mail.MailAddress.TryCreate(email, out _) || PasswordInput.Password.Length == 0) { StatusText.Text = "Bitte gib E-Mail-Adresse und Passwort ein."; return; }
        SignInButton.IsEnabled = false; EmailInput.IsEnabled = false; PasswordInput.IsEnabled = false;
        StatusText.Text = "Anmeldung läuft …";
        IAdministrationClient? candidate = null;
        try
        {
            var options = FirebaseOptions.LoadIfPresent() ?? throw new InvalidOperationException("Die Clientverbindung fehlt. Bitte richte die Verbindung gemäß der Einrichtungsanleitung ein.");
            using var identity = new FirebaseIdentityClient(options);
            var session = await identity.SignInAsync(email, PasswordInput.Password, _lifetime.Token);
            PasswordInput.Clear();
            candidate = new AdministrationClient(options, session);
            var opened = await AdministrationSession.OpenAsync(candidate, _lifetime.Token);
            candidate = opened;
            if (_closed) return;
            Session = opened; candidate = null; SignedInEmail = session.Email; DialogResult = true;
        }
        catch (OperationCanceledException) when (_closed) { }
        catch (Exception ex)
        {
            if (!_closed) StatusText.Text = ex is HttpRequestException or TaskCanceledException ? "Der Anmeldedienst ist nicht erreichbar. Prüfe die Verbindung und versuche es erneut."
                : ex is InvalidOperationException or UnauthorizedAccessException or InvalidDataException ? ex.Message : "Die Anmeldung konnte nicht abgeschlossen werden. Bitte prüfe die Einrichtung und versuche es erneut.";
        }
        finally
        {
            candidate?.Dispose(); PasswordInput.Clear();
            if (!_closed) { SignInButton.IsEnabled = true; EmailInput.IsEnabled = true; PasswordInput.IsEnabled = true; }
        }
    }
}
