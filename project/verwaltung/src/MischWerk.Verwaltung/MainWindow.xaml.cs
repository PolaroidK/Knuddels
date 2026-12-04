using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung;

public partial class MainWindow : Window
{
    readonly IAdministrationClient _client;
    readonly ISessionReads? _reads;
    bool _permissionsInitialized;
    bool _navigationBusy;
    public bool LoggedOut { get; private set; }
    /// <param name="reads">Sitzungsgebundene Lesestände der Anmeldung; ohne Zwischenspeicher <c>null</c>.</param>
    public MainWindow(IAdministrationClient client, ISessionReads? reads, string email)
    {
        InitializeComponent(); _client = client; _reads = reads; AccountText.Text = email;
        DjWorkspace.Initialize(client, reads); CreateWorkspace.Initialize(client);
        CreateWorkspace.AccountCreated += async uid => { if (await ShowPermissionsAsync()) await PermissionsWorkspace.RefreshAsync(uid); };
        Closing += ConfirmClose;
        Closed += (_, _) => { DjWorkspace.ClearSecrets(); _client.Dispose(); };
        ShowPanel(OverviewPanel, OverviewButton);
        if (reads is not null) _ = PreloadAsync(reads);
    }
    static async Task PreloadAsync(ISessionReads reads)
    {
        try { await reads.PreloadAsync(); }
        catch (Exception) { /* Der betroffene Bereich zeigt Abruffehler bei seinem nächsten Öffnen. */ }
    }
    bool ConfirmDiscard() => !(PermissionsWorkspace.HasUnsavedChanges || DjWorkspace.HasUnsavedChanges)
        || MessageBox.Show(this, "Ungespeicherte Änderungen verwerfen?", "Verwaltung", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;
    void ConfirmClose(object? sender, CancelEventArgs e) { if ((_navigationBusy || DjWorkspace.IsBusy || CreateWorkspace.IsBusy || PermissionsWorkspace.IsBusy) || !ConfirmDiscard()) e.Cancel = true; }
    bool NavigateAllowed()
    {
        if (_navigationBusy || DjWorkspace.IsBusy || CreateWorkspace.IsBusy || PermissionsWorkspace.IsBusy) return false;
        if (!ConfirmDiscard()) return false;
        PermissionsWorkspace.DiscardChanges();
        return true;
    }
    void ShowPanel(UIElement panel, Button selected)
    {
        foreach (var (view, host) in new (UIElement View, UIElement Host)[] { (OverviewPanel, OverviewPanel), (PermissionsWorkspace, PermissionsPanel), (DjWorkspace, DjPanel), (CreateWorkspace, CreatePanel) }) host.Visibility = view == panel ? Visibility.Visible : Visibility.Collapsed;
        PageTitle.Text = panel == PermissionsWorkspace ? "Konten und Rechte" : panel == DjWorkspace ? "DJ-Zugänge" : panel == CreateWorkspace ? "Konto anlegen" : "Übersicht";
        foreach (var item in new[] { OverviewButton, PermissionsButton, DjButton, CreateButton })
        { item.Background = item == selected ? (Brush)FindResource("BrandSurfaceRaised") : Brushes.Transparent; item.Foreground = (Brush)FindResource(item == selected ? "BrandGold" : "BrandMuted"); }
        if (panel != DjWorkspace) DjWorkspace.ClearSecrets();
    }
    void Overview_Click(object sender, RoutedEventArgs e) { if (NavigateAllowed()) ShowPanel(OverviewPanel, OverviewButton); }
    async void Permissions_Click(object sender, RoutedEventArgs e) { if (NavigateAllowed()) await ShowPermissionsAsync(); }
    async Task<bool> ShowPermissionsAsync()
    {
        if (_navigationBusy) return false;
        _navigationBusy = true;
        ShowPanel(PermissionsWorkspace, PermissionsButton);
        try
        {
            if (!_permissionsInitialized)
            {
                try { _permissionsInitialized = await PermissionsWorkspace.InitializeAsync(_client, _reads); }
                catch (Exception) { MessageBox.Show(this, "Konten und Rechte konnten nicht geladen werden. Bitte prüfe die Verbindung und öffne den Bereich erneut.", "Verwaltung"); }
            }
            else await PermissionsWorkspace.RefreshAsync();
            return _permissionsInitialized;
        }
        finally { _navigationBusy = false; }
    }
    async void Dj_Click(object sender, RoutedEventArgs e)
    {
        if (!NavigateAllowed()) return;
        ShowPanel(DjWorkspace, DjButton); await DjWorkspace.RefreshAsync();
    }
    void Create_Click(object sender, RoutedEventArgs e) { if (NavigateAllowed()) ShowPanel(CreateWorkspace, CreateButton); }
    void Logout_Click(object sender, RoutedEventArgs e)
    {
        if (!NavigateAllowed()) return;
        // Die bestätigte Verwerfung gilt auch für das Schließen.
        Closing -= ConfirmClose; LoggedOut = true; Close();
    }
}
