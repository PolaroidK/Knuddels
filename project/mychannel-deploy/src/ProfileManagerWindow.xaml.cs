using System.Collections.ObjectModel;
using MyChannelDeploy.Core;

namespace MyChannelDeploy;

public partial class ProfileManagerWindow : System.Windows.Window
{
    public sealed record ProfileEntry(FtpProfile Profile, bool Imported, bool Incomplete = false)
    {
        public string Origin => Imported ? (Incomplete ? "ftp.md · unvollständig" : "Aus ftp.md") : "Manuell angelegt";
    }
    private readonly ProfileStore _store;
    private readonly ImportStore _imports;
    private readonly DeploymentStore _deployments;
    private readonly ObservableCollection<ProfileEntry> _profiles = [];
    private ProfileEntry? _selected;
    private readonly UiOperation _operation;
    private string? _sourcePath;
    internal Task PendingOperation => _operation.Pending;

    public ProfileManagerWindow(ProfileStore? store = null, ImportStore? imports = null, DeploymentStore? deployments = null)
    {
        _store = store ?? new(); _imports = imports ?? new(); _deployments = deployments ?? new();
        InitializeComponent(); ProfileList.ItemsSource = _profiles;
        _operation = new(this, SetWorking, error => { StatusText.Foreground = System.Windows.Media.Brushes.LightPink; StatusText.Text = FtpErrorMessage.ForUser(error); });
        Loaded += (_, _) => _operation.Run(_ => ReloadAsync());
    }

    private async Task ReloadAsync(string? selectedName = null, bool imported = false)
    {
        var loaded = await Task.Run(() =>
        {
            var source = _imports.Load();
            string? sourceIssue = null;
            IReadOnlyList<FtpProfile> importedProfiles = source?.Profiles ?? [];
            if (source is not null)
            {
                try { importedProfiles = new ImportedSourceEditor(_imports, _store, _deployments).Read().ProfilesForEditing(); }
                catch (Exception error) { sourceIssue = FtpErrorMessage.ForUser(error); }
            }
            var entries = _store.Load().Select(p => new ProfileEntry(p, false))
                .Concat(importedProfiles.Select(p => new ProfileEntry(p, true, source?.Profiles.Contains(p) != true))).ToList();
            return (Entries: entries, Issue: sourceIssue, SourcePath: source?.SourcePath);
        });
        var entries = loaded.Entries; _sourcePath = loaded.SourcePath;
        _profiles.Clear(); foreach (var entry in entries) _profiles.Add(entry);
        ProfileList.SelectedItem = _profiles.FirstOrDefault(p => p.Profile.Name == selectedName && p.Imported == imported) ?? _profiles.FirstOrDefault();
        if (_profiles.Count == 0) NewClicked(this, new());
        if (loaded.Issue is not null) StatusText.Text = loaded.Issue;
    }

    private void ProfileSelected(object sender, System.Windows.Controls.SelectionChangedEventArgs eventArgs)
    {
        _selected = ProfileList.SelectedItem as ProfileEntry;
        if (_selected is null) return;
        var profile = _selected.Profile;
        NameBox.Text = profile.Name; NameBox.IsEnabled = false;
        ServerBox.Text = profile.Server; PortBox.Text = profile.Port.ToString();
        UserBox.Text = profile.User; PasswordBox.Password = profile.Password;
        DeleteButton.IsEnabled = !_selected.Imported;
        SaveButton.Content = _selected.Imported ? "In ftp.md speichern" : "Profil speichern";
        OriginText.Text = _selected.Imported ? "Quelle: " + _sourcePath + "\nÄnderungen werden gezielt zurückgeschrieben. Betroffene Uploads bleiben bis zum erneuten Abgleich pausiert." : "Manuelles Profil · lokal verschlüsselt gespeichert.";
        StatusText.Text = string.Empty;
    }

    private void NewClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        ProfileList.SelectedItem = null; _selected = null;
        NameBox.IsEnabled = true; NameBox.Clear(); ServerBox.Clear(); PortBox.Text = "21";
        UserBox.Clear(); PasswordBox.Clear(); DeleteButton.IsEnabled = false;
        SaveButton.Content = "Profil speichern";
        OriginText.Text = "Neues manuelles FTP-Profil · wird lokal verschlüsselt gespeichert.";
        StatusText.Text = string.Empty; NameBox.Focus();
    }

    private void SaveClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => _operation.Run(async token =>
    {
        if (!int.TryParse(PortBox.Text, out var port)) throw new ArgumentException("Der FTP-Port muss eine Zahl sein.");
        var profile = new FtpProfile(_selected?.Profile.Name ?? NameBox.Text, ServerBox.Text, port, UserBox.Text, PasswordBox.Password).Normalize();
        var selected = _selected;
        var imported = selected?.Imported == true;
        await Task.Run(() =>
        {
            if (imported) new ImportedSourceEditor(_imports, _store, _deployments).SaveProfile(selected!.Profile, profile, token);
            else
            {
                if ((_imports.Load()?.Profiles ?? []).Any(p => p.Name.Equals(profile.Name, StringComparison.OrdinalIgnoreCase) && p != profile))
                    throw new InvalidOperationException("Ein importiertes Profil besitzt diesen Namen. Bitte den Eintrag aus ftp.md bearbeiten.");
                var staged = _store.Load().ToList();
                if (selected is not null) staged[staged.IndexOf(selected.Profile)] = profile; else staged.Add(profile);
                if (selected is not null && selected.Profile != profile)
                {
                    var settings = _deployments.LoadManual();
                    _deployments.Save(settings with { Deployments = settings.Deployments.Select(d => d.Profile == profile.Name ? d with { AutomaticUpload = false } : d).ToList() });
                }
                _store.Save(staged);
            }
        }, token);
        await ReloadAsync(profile.Name, imported);
        StatusText.Foreground = System.Windows.Media.Brushes.LightGreen;
        StatusText.Text = imported ? "In ftp.md und verschlüsselt gespeichert. Betroffene Zuordnungen bitte erneut abgleichen und aktivieren." : "Profil gespeichert.";
    });

    private void DeleteClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (_selected is not { Imported: false } selected) return;
        _operation.Run(async token =>
        {
            await Task.Run(() =>
            {
                if (_deployments.LoadManual().Deployments.Any(d => d.Profile.Equals(selected.Profile.Name, StringComparison.OrdinalIgnoreCase)))
                    throw new InvalidOperationException("Das Profil wird noch von einer Bereitstellung verwendet.");
                _store.Save(_store.Load().Where(p => p != selected.Profile));
            }, token);
            await ReloadAsync(); StatusText.Text = "Manuelles Profil entfernt.";
        });
    }

    private void SetWorking(bool working)
    {
        ProfileList.IsEnabled = !working; SaveButton.IsEnabled = !working; NewButton.IsEnabled = !working;
        DeleteButton.IsEnabled = !working && _selected is { Imported: false };
        foreach (var box in new[] { NameBox, ServerBox, PortBox, UserBox }) box.IsEnabled = !working;
        NameBox.IsEnabled = !working && _selected is null; PasswordBox.IsEnabled = !working;
        if (working) StatusText.Text = "Profil wird gelesen oder gespeichert …";
    }

    private void CloseClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => Close();
}
