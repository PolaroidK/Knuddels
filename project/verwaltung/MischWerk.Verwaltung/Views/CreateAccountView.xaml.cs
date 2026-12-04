using System.Windows;
using System.Windows.Controls;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Views;

public partial class CreateAccountView : UserControl
{
    IAdministrationClient? _client;
    CreatedAccount? _created;
    public bool IsBusy { get; private set; }
    public event Action<string>? AccountCreated;
    public CreateAccountView() => InitializeComponent();
    public void Initialize(IAdministrationClient client) => _client = client;
    void SetBusy(bool value) { IsBusy = value; IsEnabled = !value; }
    async void Create_Click(object sender, RoutedEventArgs e)
    {
        if (_client is null || IsBusy) return;
        var email = EmailInput.Text.Trim();
        if (!System.Net.Mail.MailAddress.TryCreate(email, out var parsed) || parsed.Address != email) { StatusText.Text = "Bitte gib eine gültige E-Mail-Adresse ein."; return; }
        if (MessageBox.Show($"Ein neues MischWerk-Konto für {email} ohne Arbeitsrechte anlegen?", "Konto anlegen", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
        SetBusy(true); StatusText.Text = "Konto wird angelegt …";
        try { _created = await _client.CreateFirebaseAccountAsync(email); CreatedEmailText.Text = _created.Email; CreatedPanel.Visibility = Visibility.Visible; EmailInput.Clear(); ResetButton.IsEnabled = true; StatusText.Text = "Konto angelegt."; }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { SetBusy(false); }
    }
    async void Reset_Click(object sender, RoutedEventArgs e)
    {
        if (_created is null || _client is null || IsBusy) return;
        SetBusy(true);
        try { await _client.RequestPasswordResetEmailAsync(_created.Email); StatusText.Text = "Die deutsche Passwort-E-Mail wurde angefordert."; ResetButton.IsEnabled = false; }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { SetBusy(false); }
    }
    void Permissions_Click(object sender, RoutedEventArgs e) { if (_created is not null && !IsBusy) AccountCreated?.Invoke(_created.Uid); }
}
