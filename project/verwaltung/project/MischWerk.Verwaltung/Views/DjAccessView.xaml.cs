using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Views;

public partial class DjAccessView : UserControl
{
    IAdministrationClient? _client;
    ISessionReads? _reads;
    PermissionAccount? _selected;
    bool _loading = true, _busy, _dirty, _nickDirty, _passwordSync, _nickLoaded, _accessLoaded;
    long _sequence;
    public bool HasUnsavedChanges => _dirty || _nickDirty;
    public bool IsBusy => _busy;
    public DjAccessView() { InitializeComponent(); _loading = false; }
    public void Initialize(IAdministrationClient client, ISessionReads? reads) { _client = client; _reads = reads; }
    public void ClearSecrets()
    {
        _sequence++; _loading = true; _nickLoaded = false; _accessLoaded = false;
        PasswordInput.Clear(); VisiblePasswordInput.Clear(); HidePassword();
        HostInput.Clear(); PortInput.Clear(); ModeratorInput.Clear(); UsernameInput.Clear(); MountInput.Clear(); NickInput.Clear();
        TlsInput.IsChecked = true; PublicInput.IsChecked = false;
        _dirty = false; _nickDirty = false; _loading = false; EditorPanel.IsEnabled = false;
    }
    void HidePassword()
    {
        PasswordInput.Visibility = Visibility.Visible; VisiblePasswordInput.Visibility = Visibility.Collapsed;
        EyeButton.ToolTip = "Passwort anzeigen"; System.Windows.Automation.AutomationProperties.SetName(EyeButton, "Passwort anzeigen");
    }
    void SetBusy(bool value)
    {
        _busy = value; AccountSelector.IsEnabled = !value; ReloadButton.IsEnabled = !value;
        EditorPanel.IsEnabled = !value && _accessLoaded && _selected is { AccountDisabled: false };
        NickPanel.IsEnabled = _nickLoaded;
    }
    bool ConfirmDiscard() => !HasUnsavedChanges || MessageBox.Show("Ungespeicherte Änderungen an diesem DJ-Konto verwerfen?", "DJ-Konto wechseln", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;
    public async Task RefreshAsync()
    {
        if (_client is null || _busy) return;
        var uid = _selected?.Uid; SetBusy(true); ClearSecrets(); StatusText.Text = "Konten werden geladen …";
        try
        {
            var accounts = await _client.LoadPermissionAccountsAsync();
            _loading = true; AccountSelector.ItemsSource = accounts;
            AccountSelector.SelectedItem = accounts.FirstOrDefault(a => a.Uid == uid) ?? accounts.FirstOrDefault(); _loading = false;
            _selected = AccountSelector.SelectedItem as PermissionAccount;
            await LoadSelectedAsync();
        }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { _loading = false; SetBusy(false); }
    }
    async Task LoadSelectedAsync()
    {
        if (_client is null) return;
        var account = _selected; ClearSecrets();
        if (account is null) { StatusText.Text = "Keine Konten mit E-Mail-Adresse vorhanden."; return; }
        AccountHint.Text = account.AccountDisabled ? "Dieses Konto ist in Firebase gesperrt. Bearbeitung ist deaktiviert." : account.Label;
        if (account.AccountDisabled) { StatusText.Text = "Gesperrtes Konto ausgewählt."; return; }
        var sequence = _sequence;
        StatusText.Text = "DJ-Zugang wird geladen …";
        var accessTask = _client.LoadDjServerAccessAsync(account.Uid);
        var nickTask = _client.LoadDjKnuddelsNickAsync(account.Uid);
        // Beide Antworten abwarten, damit auch ein einzelner Fehler vollständig beobachtet wird.
        try { await Task.WhenAll(accessTask, nickTask); } catch (Exception) { }
        try
        {
            var access = await accessTask;
            if (sequence != _sequence) return;
            _loading = true;
            HostInput.Text = access?.Host ?? ""; PortInput.Text = access?.Port.ToString(CultureInfo.InvariantCulture) ?? "";
            ModeratorInput.Text = access?.ModeratorId ?? ""; MountInput.Text = access?.Mountpoint ?? "";
            UsernameInput.Text = access?.Username ?? ""; PasswordInput.Password = access?.Password ?? "";
            TlsInput.IsChecked = access?.Tls ?? true; PublicInput.IsChecked = access?.IsPublic ?? false;
            _loading = false;
            StatusText.Text = access is null ? "Kein DJ-Zugang hinterlegt." : "";
            _accessLoaded = true;
        }
        catch (Exception ex) { if (sequence == _sequence) StatusText.Text = UserMessages.FriendlyError(ex); return; }
        try
        {
            var nick = await nickTask;
            if (sequence != _sequence) return;
            _loading = true; NickInput.Text = nick; _loading = false; _nickLoaded = true;
            NickStatus.Text = "";
        }
        catch (Exception ex) { if (sequence == _sequence) NickStatus.Text = UserMessages.FriendlyError(ex); }
        finally { _loading = false; NickPanel.IsEnabled = _nickLoaded; }
    }
    async void Account_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || _busy) return;
        if (!ConfirmDiscard()) { _loading = true; AccountSelector.SelectedItem = _selected; _loading = false; return; }
        _selected = AccountSelector.SelectedItem as PermissionAccount; SetBusy(true);
        try { await LoadSelectedAsync(); } finally { SetBusy(false); }
    }
    void Input_Changed(object sender, RoutedEventArgs e) { if (!_loading) _dirty = true; }
    void Nick_Changed(object sender, TextChangedEventArgs e) { if (!_loading) _nickDirty = true; }
    void Moderator_Changed(object sender, TextChangedEventArgs e)
    {
        if (MountInput is not null) MountInput.Text = long.TryParse(ModeratorInput.Text, NumberStyles.None, CultureInfo.InvariantCulture, out var id) && id > 0 ? $"/dj{id:00}" : "";
        Input_Changed(sender, e);
    }
    void Password_Changed(object sender, RoutedEventArgs e)
    {
        if (_passwordSync) return;
        _passwordSync = true; VisiblePasswordInput.Text = PasswordInput.Password; _passwordSync = false; Input_Changed(sender, e);
    }
    void VisiblePassword_Changed(object sender, TextChangedEventArgs e)
    {
        if (_passwordSync) return;
        _passwordSync = true; PasswordInput.Password = VisiblePasswordInput.Text; _passwordSync = false; Input_Changed(sender, e);
    }
    void Eye_Click(object sender, RoutedEventArgs e)
    {
        if (VisiblePasswordInput.Visibility == Visibility.Visible) HidePassword();
        else { VisiblePasswordInput.Visibility = Visibility.Visible; PasswordInput.Visibility = Visibility.Collapsed; EyeButton.ToolTip = "Passwort verbergen"; System.Windows.Automation.AutomationProperties.SetName(EyeButton, "Passwort verbergen"); }
    }
    async void Save_Click(object sender, RoutedEventArgs e)
    {
        if (_client is null || _selected is null || _busy) return;
        if (!int.TryParse(PortInput.Text, out var port)) { StatusText.Text = "Der Port muss eine Zahl zwischen 1 und 65535 sein."; return; }
        var access = new DjServerAccess(HostInput.Text, port, MountInput.Text, ModeratorInput.Text, UsernameInput.Text, PasswordInput.Password, TlsInput.IsChecked == true, PublicInput.IsChecked == true);
        SetBusy(true); StatusText.Text = "DJ-Zugang wird gespeichert …";
        try { await _client.SaveDjServerAccessAsync(_selected.Uid, access); _dirty = false; StatusText.Text = "DJ-Zugang dauerhaft gespeichert."; }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { HidePassword(); SetBusy(false); }
    }
    async void SaveNick_Click(object sender, RoutedEventArgs e)
    {
        if (_client is null || _selected is null || _busy || !_nickLoaded) return;
        SetBusy(true); NickStatus.Text = "Knuddels-Zuordnung wird gespeichert …";
        try { var nick = await _client.SaveDjKnuddelsNickAsync(_selected.Uid, NickInput.Text); _loading = true; NickInput.Text = nick; _loading = false; _nickDirty = false; NickStatus.Text = nick.Length == 0 ? "Knuddels-Zuordnung aufgehoben." : "Knuddels-Zuordnung dauerhaft gespeichert."; }
        catch (Exception ex) { NickStatus.Text = UserMessages.FriendlyError(ex); }
        finally { _loading = false; SetBusy(false); }
    }
    async void Reload_Click(object sender, RoutedEventArgs e) { if (ConfirmDiscard()) { _reads?.InvalidateReads(); await RefreshAsync(); } }
}
