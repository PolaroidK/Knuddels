using System.IO;
using MyChannelDeploy.Core;

namespace MyChannelDeploy;

public partial class ImportWindow : System.Windows.Window
{
    private MarkdownImport? _document;
    private ImportedSource? _stored;
    private readonly ImportStore _store;
    private readonly Func<FtpProfile, CancellationToken, Task<IReadOnlyList<string>>> _targets;
    private readonly UiOperation _operation;
    internal Task PendingOperation => _operation.Pending;

    public ImportWindow(ImportStore? store = null, string? sourcePath = null,
        Func<FtpProfile, CancellationToken, Task<IReadOnlyList<string>>>? targets = null)
    {
        _store = store ?? new();
        _targets = targets ?? ((profile, token) => new FtpWebRequestRemoteTreeReader(profile, "/ftp/placeholder").ListApplicationTargetsAsync(token));
        InitializeComponent();
        _operation = new(this, SetWorking, error => StatusText.Text = "Nicht übernommen; Import bleibt pausiert. " + FtpErrorMessage.ForUser(error));
        Loaded += (_, _) => _operation.Run(async token =>
        {
            var stored = await Task.Run(_store.Load, token);
            var path = sourcePath ?? stored?.SourcePath;
            if (path is not null) await ReadAsync(path, token);
        });
    }

    private async Task ReadAsync(string path, CancellationToken token)
    {
        var loaded = await Task.Run(() => (Document: new MarkdownImport(path), Stored: _store.Load()), token);
        token.ThrowIfCancellationRequested();
        _document = loaded.Document; _stored = loaded.Stored; SourceText.Text = path;
        var removed = _stored?.Projects.Where(old => !_document.Source.Projects.Any(p => p.Name == old.Name || p.Project.Equals(old.Project, StringComparison.OrdinalIgnoreCase)))
            .Select(p => p with { AutomaticUpload = false, Issue = "Projekt nicht mehr in Quelle enthalten; pausiert." }) ?? [];
        ProjectsBox.ItemsSource = _document.Source.Projects.Concat(removed).ToList(); ProjectsBox.SelectedIndex = 0;
        StatusText.Text = string.Join("\n", _document.Source.Issues);
    }

    private void OpenClicked(object sender, System.Windows.RoutedEventArgs e)
    {
        var dialog = new Microsoft.Win32.OpenFileDialog { Filter = "Markdown|*.md", CheckFileExists = true };
        if (dialog.ShowDialog(this) == true) _operation.Run(token => ReadAsync(dialog.FileName, token));
    }
    private void ProjectSelected(object sender, System.Windows.Controls.SelectionChangedEventArgs e)
    {
        TargetsBox.ItemsSource = null; AutomaticBox.IsChecked = false;
        if (ProjectsBox.SelectedItem is not ImportProject project) return;
        ProjectText.Text = $"Nick: {project.Nick} · FTP-Profil: {project.Profile ?? "nicht eindeutig"}\nUpload: {project.UploadDirectory}\nFreigabe: {project.ReadyFile}\nBisheriges Ziel: {project.Target}";
        ProfilesBox.ItemsSource = _document?.ProfilesFor(project);
        ProfilesBox.SelectedItem = _document?.ProfilesFor(project).FirstOrDefault(p => p.Name == project.Profile);
        StatusText.Text = project.Issue ?? "Einrichtung bleibt bis zum ausdrücklichen Speichern pausiert.";
        var old = _stored?.Projects.FirstOrDefault(p => p.Name == project.Name);
        AutomaticBox.IsChecked = project.Issue is null && _stored?.Sha256 == _document?.Source.Sha256 && old?.AutomaticUpload == true && old.Target == project.Target;
    }
    private void LoadTargetsClicked(object sender, System.Windows.RoutedEventArgs e)
    {
        if (_document is null || ProjectsBox.SelectedItem is not ImportProject project) return;
        if (!_document.Source.Projects.Contains(project)) { StatusText.Text = "Dieser Eintrag ist nicht mehr in der Quelle enthalten und bleibt pausiert."; return; }
        _operation.Run(async token =>
        {
            TargetsBox.ItemsSource = null;
            var profile = ProfilesBox.SelectedItem as FtpProfile ?? throw new InvalidDataException("Für dieses Projekt fehlen eindeutige vollständige Zugangsdaten.");
            StatusText.Text = "FTP-Ordner werden gelesen …";
            var targets = await Task.Run(() => _targets(profile, token), token); token.ThrowIfCancellationRequested();
            TargetsBox.ItemsSource = targets; TargetsBox.SelectedItem = targets.FirstOrDefault(t => t == project.Target);
            StatusText.Text = targets.Count == 0 ? "Keine auswählbaren Anwendungsordner vorhanden." : "Zielordner auswählen. Es werden keine Serverordner angelegt.";
        });
    }
    private void SaveClicked(object sender, System.Windows.RoutedEventArgs e)
    {
        if (_document is not { } document || ProjectsBox.SelectedItem is not ImportProject project || TargetsBox.SelectedItem is not string target)
        { StatusText.Text = "Bitte ein Projekt und einen geprüften FTP-Zielordner auswählen."; return; }
        _operation.Run(async token =>
        {
            var profile = ProfilesBox.SelectedItem as FtpProfile ?? throw new InvalidDataException("Bitte einen vollständigen Zugang auswählen.");
            var automatic = AutomaticBox.IsChecked == true;
            if (!Path.IsPathFullyQualified(project.UploadDirectory ?? "") || !Path.IsPathFullyQualified(project.ReadyFile ?? "") || string.IsNullOrWhiteSpace(project.AppName))
                throw new InvalidDataException("Appname, konkreter Releaseordner und Freigabedatei müssen zuerst in der Quelle ergänzt werden.");
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token); timeout.CancelAfter(TimeSpan.FromSeconds(30));
            var targets = await Task.Run(() => _targets(profile, timeout.Token), timeout.Token); timeout.Token.ThrowIfCancellationRequested();
            if (!targets.Contains(target)) throw new IOException("Das gewählte FTP-Ziel wurde verändert. Bitte erneut prüfen.");
            await Task.Run(() =>
            {
                var previous = _store.Load();
                _store.Validate(document.Source with { Projects = document.Source.Projects.Select(p => p.Name == project.Name ? p with { Profile = profile.Name, Target = target, Issue = null } : p).ToList() });
                if (previous is not null) _store.Save(previous with { Projects = previous.Projects.Select(p => p with { AutomaticUpload = false }).ToList() });
                document.SetAssignment(project.Name, profile, target, automatic, token);
                var updated = new MarkdownImport(document.Source.SourcePath).Source;
                updated = updated with
                {
                    Projects = updated.Projects.Select(p => p with
                    {
                        AutomaticUpload = !token.IsCancellationRequested && (p.Name == project.Name ? automatic :
                    previous?.Projects.Any(old => old == p && old.AutomaticUpload) == true &&
                    previous.Profiles.Any(old => old.Name == p.Profile && updated.Profiles.Contains(old)))
                    }).ToList()
                };
                _store.Save(updated);
            }, token);
        }, () => DialogResult = true);
    }
    private void CancelClicked(object sender, System.Windows.RoutedEventArgs e) => Close();
    private void ProfileChanged(object sender, System.Windows.Controls.SelectionChangedEventArgs e) => TargetsBox.ItemsSource = null;
    private void ImportPausedClicked(object sender, System.Windows.RoutedEventArgs e)
    {
        if (_document is not { } document) { StatusText.Text = "Bitte zuerst eine gültige Quelle einlesen."; return; }
        _operation.Run(token => Task.Run(() =>
        {
            var previous = _store.Load();
            if (previous is not null) _store.Save(previous with { Projects = previous.Projects.Select(p => p with { AutomaticUpload = false }).ToList() });
            document.PauseAll(token);
            var fresh = new MarkdownImport(document.Source.SourcePath).Source;
            _store.Save(fresh with { Projects = fresh.Projects.Select(p => p with { AutomaticUpload = false }).ToList() });
        }, token), () => DialogResult = true);
    }
    private void SetWorking(bool working)
    {
        foreach (var control in new System.Windows.UIElement[] { OpenButton, ProjectsBox, ProfilesBox, TargetsBox, LoadButton, AutomaticBox, SaveButton, PauseButton }) control.IsEnabled = !working;
        if (working) StatusText.Text = "Import wird gelesen oder gespeichert …";
    }
}
