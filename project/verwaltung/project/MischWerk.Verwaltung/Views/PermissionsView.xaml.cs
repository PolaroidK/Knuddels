using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Controls;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Views;

public partial class PermissionsView : UserControl
{
    readonly ObservableCollection<PermissionChoice> _choices = [];
    IAdministrationClient? _repository;
    ISessionReads? _reads;
    PermissionAccount? _selected;
    bool _loading, _dirty, _busy;
    long _sequence;
    EditorialBinding? _binding;
    long _bindingSequence;
    internal Func<string, string, bool>? ConfirmAction { get; set; }
    public bool HasUnsavedChanges => _dirty;
    public bool IsBusy => _busy;
    public void DiscardChanges()
    {
        _loading = true;
        AccountNameInput.Text = _selected?.DisplayName ?? "";
        EnabledInput.IsChecked = _selected?.Enabled == true;
        foreach (var choice in _choices) choice.IsGranted = _selected?.Permissions.GetValueOrDefault(choice.Key) == true;
        _dirty = false; _loading = false; UpdateSave();
    }
    bool Confirm(string message, string title) => ConfirmAction?.Invoke(message, title)
        ?? MessageBox.Show(message, title, MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;
    public PermissionsView() { _loading = true; InitializeComponent(); PermissionItems.ItemsSource = _choices; _loading = false; }

    public async Task<bool> InitializeAsync(IAdministrationClient repository, ISessionReads? reads)
    {
        _repository = repository; _reads = reads;
        var self = await repository.LoadOwnPermissionsAsync();
        if (!self.CanManagePermissions) return false;
        _loading = true;
        _choices.Clear();
        foreach (var item in self.Catalog) _choices.Add(new(item));
        _loading = false;
        await RefreshAsync();
        return true;
    }

    public async Task RefreshAsync(string? selectedUid = null)
    {
        if (_repository is null || _busy) return;
        _busy = true; ReloadButton.IsEnabled = false; AccountSelector.IsEnabled = false; EditorPanel.IsEnabled = false;
        StatusText.Text = "Konten werden geladen …";
        try
        {
            var accounts = await _repository.LoadPermissionAccountsAsync();
            _loading = true;
            var wanted = selectedUid ?? _selected?.Uid;
            AccountSelector.ItemsSource = accounts;
            AccountSelector.SelectedItem = accounts.FirstOrDefault(item => item.Uid == wanted) ?? accounts.FirstOrDefault(item => !item.IsOwner && !item.AccountDisabled) ?? accounts.FirstOrDefault();
            _loading = false;
            await SelectAsync(AccountSelector.SelectedItem as PermissionAccount);
            StatusText.Text = accounts.Count == 0 ? "Keine Konten vorhanden." : "";
        }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { _loading = false; _busy = false; ReloadButton.IsEnabled = true; AccountSelector.IsEnabled = true; UpdateSave(); }
    }

    Task SelectAsync(PermissionAccount? account)
    {
        var sequence = ++_sequence;
        _loading = true; _selected = account; _dirty = false;
        _binding = null; _bindingSequence++; BindingSaveButton.IsEnabled = false; ProfileSelector.ItemsSource = null; BindingStatus.Text = "";
        AccountNameInput.Text = account?.DisplayName ?? "";
        EnabledInput.IsChecked = account?.Enabled == true;
        foreach (var choice in _choices) choice.IsGranted = account?.Permissions.GetValueOrDefault(choice.Key) == true;
        EnabledInput.IsEnabled = account?.IsOwner != true;
        PermissionItems.IsEnabled = account?.IsOwner != true;
        SaveButton.Content = account?.IsOwner == true ? "Namen speichern" : "Berechtigungen speichern";
        OwnerHintText.Text = account?.IsOwner == true ? "Inhaberkonto" : account?.AccountDisabled == true ? "Konto gesperrt" : "";
        OwnerHintText.Visibility = OwnerHintText.Text.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
        _loading = false;
        EditorPanel.IsEnabled = account is not null && !account.AccountDisabled;
        HistoryText.Text = "Änderungsverlauf wird geladen …";
        UpdateSave();
        if (account is null || _repository is null) { HistoryText.Text = ""; return Task.CompletedTask; }
        _ = LoadHistoryAsync(account, sequence);
        if (BindingTab.IsSelected) _ = LoadBindingAsync(account, sequence);
        return Task.CompletedTask;
    }
    async void PermissionTab_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (RightsActions is not null && ReferenceEquals(e.OriginalSource, PermissionTabs)) RightsActions.Visibility = BindingTab?.IsSelected == true ? Visibility.Collapsed : Visibility.Visible;
        if (!ReferenceEquals(e.OriginalSource, PermissionTabs) || BindingTab?.IsSelected != true || _selected is null || _repository is null) return;
        await LoadBindingAsync(_selected, _sequence);
    }
    async Task LoadBindingAsync(PermissionAccount account, long sequence)
    {
        if (_repository is null) return;
        var generation = ++_bindingSequence;
        BindingSaveButton.IsEnabled = false; BindingStatus.Text = "Zuordnung wird geladen …";
        try
        {
            var value = await _repository.LoadEditorialBindingAsync(account.Uid);
            if (sequence != _sequence || generation != _bindingSequence) return;
            _binding = value;
            var options = new[] { new EditorialProfile("", "Keine Zuordnung") }.Concat(value.Profiles).ToArray();
            ProfileSelector.ItemsSource = options;
            ProfileSelector.SelectedItem = options.FirstOrDefault(item => item.Id == (value.ProfileId ?? ""));
            BindingNick.Text = string.IsNullOrWhiteSpace(value.Nick) ? "Kein Moderationsnick zugeordnet." : $"Moderationsnick: {value.Nick}";
            BindingStatus.Text = ProfileSelector.SelectedItem is null ? "Das zugeordnete Profil ist nicht mehr verfügbar." : "";
            BindingSaveButton.IsEnabled = !account.AccountDisabled && ProfileSelector.SelectedItem is not null;
        }
        catch (Exception ex) { if (sequence == _sequence && generation == _bindingSequence) BindingStatus.Text = UserMessages.FriendlyError(ex); }
    }
    async void BindingSave_Click(object sender, RoutedEventArgs e)
    {
        if (_repository is null || _selected is null || _binding is null || ProfileSelector.SelectedItem is not EditorialProfile profile) return;
        var account = _selected; var sequence = _sequence;
        BindingSaveButton.IsEnabled = false; BindingStatus.Text = "Zuordnung wird gespeichert …";
        try
        {
            await _repository.SaveEditorialBindingAsync(account.Uid, profile.Id.Length == 0 ? null : profile.Id, _binding.Revision);
            if (sequence == _sequence) { await LoadBindingAsync(account, sequence); BindingStatus.Text = "Zuordnung gespeichert."; }
        }
        catch (Exception ex) { if (sequence == _sequence) { BindingStatus.Text = UserMessages.FriendlyError(ex); BindingSaveButton.IsEnabled = true; } }
    }
    void BindingSelection_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (BindingSaveButton is not null) BindingSaveButton.IsEnabled = _binding is not null && _selected?.AccountDisabled == false && ProfileSelector.SelectedItem is not null;
    }
    async Task LoadHistoryAsync(PermissionAccount account, long sequence)
    {
        if (_repository is null) return;
        try
        {
            var history = await _repository.LoadPermissionHistoryAsync(account.Uid);
            if (sequence == _sequence) HistoryText.Text = history.Count == 0 ? "Keine Änderungen." : FormatHistory(history);
        }
        catch (Exception ex) { if (sequence == _sequence) HistoryText.Text = UserMessages.FriendlyError(ex); }
    }

    async void Account_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || _busy) return;
        if (_dirty && !Confirm("Die ungespeicherte Auswahl verwerfen und ein anderes Konto öffnen?", "Konto wechseln"))
        {
            _loading = true; AccountSelector.SelectedItem = _selected; _loading = false; return;
        }
        await SelectAsync(AccountSelector.SelectedItem as PermissionAccount);
    }
    void Input_Changed(object sender, RoutedEventArgs e) { if (!_loading) { _dirty = true; UpdateSave(); } }
    void Permission_Changed(object sender, RoutedEventArgs e)
    {
        if (_loading || _selected?.IsOwner == true || sender is not CheckBox box || box.DataContext is not PermissionChoice changed) return;
        _loading = true;
        changed.IsGranted = box.IsChecked == true;
        if (_selected?.Revision == 0 && changed.IsGranted) EnabledInput.IsChecked = true;
        _loading = false; _dirty = true; UpdateSave();
    }
    void UpdateSave() => SaveButton.IsEnabled = _selected is not null && !_selected.AccountDisabled && !_busy && _dirty;
    async void Save_Click(object sender, RoutedEventArgs e)
    {
        if (_repository is null || _selected is null || _busy || !_dirty) return;
        var account = _selected;
        var permissions = _choices.ToDictionary(item => item.Key, item => item.IsGranted);
        var enabled = EnabledInput.IsChecked == true;
        var changes = _choices.Where(item => !account.IsOwner && item.IsGranted != account.Permissions.GetValueOrDefault(item.Key))
            .Select(item => $"{(item.IsGranted ? "Freigeben" : "Entziehen")}: {item.Label}").ToList();
        if (!account.IsOwner && enabled != account.Enabled) changes.Add(enabled ? "Arbeitszugang aktivieren" : "Arbeitszugang pausieren");
        if (AccountNameInput.Text.Trim() != account.DisplayName) changes.Add("Deinen privaten Kontonamen ändern");
        if (!Confirm($"Für {account.Label}:\n\n{string.Join("\n", changes)}\n\nDiese Auswahl jetzt verbindlich speichern?", "Berechtigungen speichern")) return;
        _busy = true; EditorPanel.IsEnabled = false; AccountSelector.IsEnabled = false; ReloadButton.IsEnabled = false;
        StatusText.Text = "Berechtigungen werden gespeichert …";
        bool saved = false;
        try
        {
            if (account.IsOwner) await _repository.SavePrivateAccountNameAsync(account.Uid, AccountNameInput.Text, nameRevision: account.NameRevision);
            else await _repository.SavePermissionsAsync(account, enabled, AccountNameInput.Text, permissions);
            _dirty = false; saved = true;
        }
        catch (Exception ex) { StatusText.Text = UserMessages.FriendlyError(ex); }
        finally { _busy = false; EditorPanel.IsEnabled = !account.AccountDisabled; AccountSelector.IsEnabled = true; ReloadButton.IsEnabled = true; UpdateSave(); }
        if (saved) { await RefreshAsync(account.Uid); StatusText.Text = "Gespeichert."; }
    }
    async void Reload_Click(object sender, RoutedEventArgs e)
    {
        if (_dirty && !Confirm("Die ungespeicherte Auswahl verwerfen und neu laden?", "Neu laden")) return;
        _reads?.InvalidateReads();
        await RefreshAsync();
    }
    async void Discard_Click(object sender, RoutedEventArgs e) => await SelectAsync(_selected);

    /// <summary>Formatiert den bestätigten Verlauf in Ortszeit; private Namenswerte werden nicht angezeigt.</summary>
    internal static string FormatHistory(IEnumerable<PermissionHistoryEntry> entries) => string.Join(Environment.NewLine, entries.Select(entry =>
    {
        var changes = entry.Changes.Select(item => $"{item.Label}: {(item.Granted ? "freigegeben" : "entzogen")}").ToList();
        if (entry.EnabledBefore != entry.EnabledAfter) changes.Add(entry.EnabledAfter ? "Arbeitszugang aktiviert" : "Arbeitszugang pausiert");
        if (entry.NameChanged) changes.Add("Kontobeschriftung geändert");
        return $"{entry.ChangedAt.LocalDateTime:g} · {string.Join("; ", changes)}";
    }));
}
