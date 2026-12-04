using System.Net.Http;
using System.IO;
using System.Windows;
using System.Windows.Media;
using Brush = System.Windows.Media.Brush;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

namespace MischWerk.Musikredaktion.Views;

public partial class LoginWindow : Window
{
    private readonly FirebaseIdentityClient _identityClient;

    public FirebaseSession? Session { get; private set; }
    public UserProfile? Profile { get; private set; }
    public bool OpenLocalPreview { get; private set; }

    public LoginWindow(FirebaseIdentityClient identityClient, string? initialMessage = null)
    {
        InitializeComponent();
        _identityClient = identityClient;
        MaxWidth = Math.Max(1, SystemParameters.WorkArea.Width - 32);
        if (!string.IsNullOrWhiteSpace(initialMessage)) ShowMessage(initialMessage, isError: true);
        Loaded += (_, _) => EmailInput.Focus();
    }

    private async void SignIn_Click(object sender, RoutedEventArgs e)
    {
        ErrorText.Visibility = Visibility.Collapsed;
        SignInButton.IsEnabled = false;
        try
        {
            var result = await _identityClient.SignInAsync(EmailInput.Text.Trim(), PasswordInput.Password);
            Session = result.Session;
            Profile = result.Profile;
            DialogResult = true;
        }
        catch (Exception ex) when (ex is InvalidOperationException or IOException or HttpRequestException or System.Security.Cryptography.CryptographicException or UnauthorizedAccessException)
        {
            ErrorText.Text = ex.Message;
            ErrorText.Visibility = Visibility.Visible;
        }
        finally
        {
            SignInButton.IsEnabled = true;
        }
    }

    private async void ForgotPassword_Click(object sender, RoutedEventArgs e)
    {
        ErrorText.Visibility = Visibility.Collapsed;
        var email = EmailInput.Text.Trim();
        if (string.IsNullOrWhiteSpace(email))
        {
            ShowMessage("Gib zuerst deine E-Mail-Adresse ein.", isError: true);
            EmailInput.Focus();
            return;
        }

        ResetPasswordLink.IsEnabled = false;
        SignInButton.IsEnabled = false;
        try
        {
            await _identityClient.SendPasswordResetEmailAsync(email);
            ShowMessage("Wenn für diese Adresse ein Firebase-Konto besteht, wurde eine E-Mail mit Anweisungen zum Zurücksetzen gesendet.", isError: false);
        }
        catch (Exception ex) when (ex is InvalidOperationException or HttpRequestException)
        {
            ShowMessage(ex.Message, isError: true);
        }
        finally
        {
            ResetPasswordLink.IsEnabled = true;
            SignInButton.IsEnabled = true;
        }
    }

    private void ShowMessage(string message, bool isError)
    {
        ErrorText.Text = message;
        ErrorText.Foreground = (Brush)FindResource(isError ? "BrandWarning" : "BrandMuted");
        ErrorText.Visibility = Visibility.Visible;
    }

    private void Preview_Click(object sender, RoutedEventArgs e)
    {
        OpenLocalPreview = true;
        DialogResult = true;
    }

    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
