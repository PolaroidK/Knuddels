using System.IO;
using MyChannelDeploy.Core;

namespace MyChannelDeploy;

public partial class DeploymentEditorWindow : System.Windows.Window
{
    private readonly DeploymentStore _store;
    private readonly ImportStore _imports;
    private readonly ProfileStore _profiles;
    private readonly DeploymentDefinition? _existing;
    private readonly Func<FtpProfile, CancellationToken, Task<IReadOnlyList<string>>> _targets;
    private readonly UiOperation _operation;
    private bool _loaded;
    private readonly string? _initialProject;
    internal Task PendingOperation => _operation.Pending;

    public DeploymentEditorWindow(DeploymentDefinition? existing = null, string? initialProject = null,
        DeploymentStore? store = null, ImportStore? imports = null, ProfileStore? profiles = null,
        Func<FtpProfile, CancellationToken, Task<IReadOnlyList<string>>>? targets = null)
    {
        _store = store ?? new(); _imports = imports ?? new(); _profiles = profiles ?? new(); _existing = existing; _initialProject = initialProject;
        _targets = targets ?? ((profile, token) => new FtpWebRequestRemoteTreeReader(profile, "/ftp/placeholder").ListApplicationTargetsAsync(token));
        InitializeComponent();
        _operation = new(this, working => { FormGrid.IsEnabled = !working; SaveButton.IsEnabled = !working && _loaded; if (working) StatusText.Text = "Zuordnung wird gelesen oder geprüft …"; },
            error => StatusText.Text = FtpErrorMessage.ForUser(error));
        Loaded += (_, _) => _operation.Run(LoadAsync);
        SourceText.Text = "Manuelle Zuordnung · wird lokal gespeichert. Für Knuddels-UserApps Releaseordner, Freigabedatei und Appname ausfüllen oder ftp.md importieren verwenden.";
        foreach (var box in new[] { ProjectBox, UploadBox, ReadyBox, AppNameBox, RootBox })
            box.TextChanged += (_, _) => AutomaticUploadBox.IsChecked = false;
        ProfileBox.SelectionChanged += (_, _) => AutomaticUploadBox.IsChecked = false;
    }

    private async Task LoadAsync(CancellationToken token)
    {
        var existing = _existing;
        var available = await Task.Run(() =>
        {
            IReadOnlyList<FtpProfile> available = ProfileCatalog.Load(_profiles, _imports);
            if (_existing?.ImportSource is not null)
            {
                var document = new ImportedSourceEditor(_imports, _profiles, _store).Read();
                available = document.ProfilesFor(document.Source.Projects.Single(p => p.Name == _existing.Name));
            }
            return available;
        }, token);
        token.ThrowIfCancellationRequested();
        if (existing?.ImportSource is not null)
        {
            SourceText.Text = "Aus ftp.md · Änderungen werden in diese Quelle zurückgeschrieben: " + existing.ImportSource;
            NameBox.IsReadOnly = true; SaveButton.Content = "In ftp.md speichern";
        }
        ProfileBox.ItemsSource = available;
        if (existing is not null)
        {
            Title = "App-Zuordnung bearbeiten";
            DeleteButton.Visibility = existing.ImportSource is null ? System.Windows.Visibility.Visible : System.Windows.Visibility.Collapsed;
            NameBox.Text = existing.Name; ProjectBox.Text = existing.Project; RootBox.Text = existing.Root;
            UploadBox.Text = existing.UploadDirectory ?? ""; ReadyBox.Text = existing.ReadyFile ?? ""; AppNameBox.Text = existing.AppName ?? "";
            ProfileBox.SelectedItem = available.FirstOrDefault(p => p.Name.Equals(existing.Profile, StringComparison.OrdinalIgnoreCase));
            AutomaticUploadBox.IsChecked = existing.AutomaticUpload == true;
        }
        else
        {
            ProjectBox.Text = _initialProject ?? "";
            NameBox.Text = _initialProject is null ? "" : Path.GetFileName(_initialProject.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
            if (available.Count > 0) ProfileBox.SelectedIndex = 0;
        }
        _loaded = true; StatusText.Text = string.Empty;
    }

    private void SaveClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => _operation.Run(async token =>
    {
        if (ProfileBox.SelectedItem is not FtpProfile profile) throw new InvalidOperationException("Bitte zuerst ein vollständiges FTP-Konto anlegen oder auswählen.");
        var form = new[] { NameBox.Text, ProjectBox.Text, UploadBox.Text, ReadyBox.Text, AppNameBox.Text, RootBox.Text };
        var hasRelease = new[] { UploadBox.Text, ReadyBox.Text, AppNameBox.Text }.Any(s => !string.IsNullOrWhiteSpace(s));
        if (_existing?.ImportSource is not null && !hasRelease) throw new InvalidDataException("Importierte UserApps benötigen Releaseordner, Freigabedatei und Appname.");
        var deployment = new DeploymentDefinition(NameBox.Text, ProjectBox.Text, profile.Name, RootBox.Text, AutomaticUploadBox.IsChecked == true,
            hasRelease ? UploadBox.Text.Trim() : null, hasRelease ? ReadyBox.Text.Trim() : null, hasRelease ? AppNameBox.Text.Trim() : null,
            _existing?.ImportSource, _existing?.ImportDigest).Normalize();
        if (deployment.ReadyFile is not null && Path.GetFullPath(deployment.ReadyFile).StartsWith(Path.GetFullPath(deployment.UploadDirectory!).TrimEnd('\\', '/') + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Die Freigabedatei muss außerhalb des Releaseordners liegen.");
        if (deployment.AutomaticUpload == true)
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
            timeout.CancelAfter(TimeSpan.FromSeconds(30));
            var targets = await Task.Run(() => _targets(profile, timeout.Token), timeout.Token); timeout.Token.ThrowIfCancellationRequested();
            if (!targets.Contains(deployment.Root)) throw new InvalidDataException("Der FTP-Zielordner wurde auf diesem Konto nicht gefunden.");
            if (!form.SequenceEqual(new[] { NameBox.Text, ProjectBox.Text, UploadBox.Text, ReadyBox.Text, AppNameBox.Text, RootBox.Text }) ||
                !Equals(ProfileBox.SelectedItem, profile) || AutomaticUploadBox.IsChecked != true)
                throw new IOException("Die Auswahl wurde während der Prüfung geändert. Bitte erneut speichern.");
        }
        await Task.Run(() =>
        {
            if (_existing?.ImportSource is not null)
                new ImportedSourceEditor(_imports, _profiles, _store).SaveProject(_existing.Name, deployment, deployment.AutomaticUpload == true, token);
            else
            {
                var imported = _imports.Load()?.Projects ?? [];
                if (imported.Any(p => p.Name.Equals(deployment.Name, StringComparison.OrdinalIgnoreCase) || p.Project.Equals(deployment.Project, StringComparison.OrdinalIgnoreCase)))
                    throw new InvalidDataException("Eine importierte Zuordnung verwendet diesen Namen oder Projektordner bereits. Bitte den vorhandenen Eintrag bearbeiten.");
                var settings = _store.LoadManual(); var entries = settings.Deployments.ToList();
                var index = _existing is null ? -1 : entries.FindIndex(d => d.Name.Equals(_existing.Name, StringComparison.OrdinalIgnoreCase));
                if (_existing is not null && (index < 0 || entries[index] != _existing))
                    throw new IOException("Die Zuordnung wurde seit dem Öffnen geändert. Bitte erneut öffnen.");
                if (index >= 0) entries[index] = deployment; else entries.Add(deployment);
                var allProfiles = ProfileCatalog.Load(_profiles, _imports);
                var otherTargets = entries.Where(d => d != deployment).Select(d => (d.Profile, Target: d.Root))
                        .Concat(imported.Select(p => (Profile: p.Profile ?? "", Target: p.Target)));
                if (otherTargets.Any(t => t.Target.Equals(deployment.Root, StringComparison.OrdinalIgnoreCase) &&
                        allProfiles.Any(p => p.Name.Equals(t.Profile, StringComparison.OrdinalIgnoreCase) && p.Server.Equals(profile.Server, StringComparison.OrdinalIgnoreCase) && p.Port == profile.Port && p.User == profile.User)))
                    throw new InvalidDataException("Das FTP-Konto und Ziel wird bereits durch eine andere Zuordnung verwendet.");
                _store.Save(new(settings.Projects.Append(deployment.Project).ToList(), entries));
            }
        }, token);
    }, () => DialogResult = true);

    private void CancelClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => Close();

    private void DeleteClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (_existing is null || _existing.ImportSource is not null) return;
        if (System.Windows.MessageBox.Show(this, $"Die Zuordnung „{_existing.Name}“ wirklich löschen? Die Dateien auf dem FTP-Server bleiben unverändert.",
            "Zuordnung löschen", System.Windows.MessageBoxButton.YesNo, System.Windows.MessageBoxImage.Warning) != System.Windows.MessageBoxResult.Yes) return;
        try
        {
            var settings = _store.LoadManual();
            _store.Save(new(settings.Projects, settings.Deployments.Where(d => d.Name != _existing.Name).ToList())); DialogResult = true;
        }
        catch (Exception error) { StatusText.Text = FtpErrorMessage.ForUser(error); }
    }
}
