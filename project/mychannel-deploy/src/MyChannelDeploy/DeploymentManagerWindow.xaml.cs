using System.Collections.ObjectModel;
using MyChannelDeploy.Core;

namespace MyChannelDeploy;

public partial class DeploymentManagerWindow : System.Windows.Window
{
    public sealed record DeploymentEntry(DeploymentDefinition Definition, string Origin, string Status);
    public ObservableCollection<DeploymentEntry> Deployments { get; } = [];

    public DeploymentEntry? SelectedDeployment { get; set; }

    private readonly DeploymentStore _store;
    private readonly ImportStore _imports;
    private readonly ProfileStore _profiles;
    private readonly UiOperation _operation;
    internal Task PendingOperation => _operation.Pending;

    public bool HasChanges { get; private set; }

    public DeploymentManagerWindow(DeploymentStore? store = null, ImportStore? imports = null, ProfileStore? profiles = null)
    {
        _store = store ?? new(); _imports = imports ?? new(); _profiles = profiles ?? new();
        InitializeComponent();
        DataContext = this;
        _operation = new(this, working => DeploymentGrid.IsEnabled = !working, error => StatusText.Text = FtpErrorMessage.ForUser(error));
        Loaded += (_, _) => _operation.Run(_ => LoadDeploymentsAsync());
    }

    private async Task LoadDeploymentsAsync()
    {
        var selectedName = SelectedDeployment?.Definition.Name;
        var loaded = await Task.Run(() => (Manual: _store.LoadManual().Deployments, Source: _imports.Load()));
        Deployments.Clear();
        foreach (var deployment in loaded.Manual)
        {
            Deployments.Add(new(deployment, "Manuell", deployment.AutomaticUpload == true ? "Aktiviert" : "Pausiert"));
        }
        var source = loaded.Source;
        foreach (var project in source?.Projects ?? [])
            Deployments.Add(new(new DeploymentDefinition(project.Name, project.Project, project.Profile ?? "", project.Target,
                project.AutomaticUpload, project.UploadDirectory, project.ReadyFile, project.AppName, source!.SourcePath, source.Sha256),
                "ftp.md", project.Issue ?? (project.AutomaticUpload ? "Aktiviert" : "Pausiert")));

        SelectedDeployment = Deployments.FirstOrDefault(item => string.Equals(item.Definition.Name, selectedName, StringComparison.OrdinalIgnoreCase))
            ?? Deployments.FirstOrDefault();
        DeploymentGrid.SelectedItem = SelectedDeployment;
    }

    private void NewClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => _operation.Run(async _ =>
    {
        var editor = new DeploymentEditorWindow(store: _store, imports: _imports, profiles: _profiles) { Owner = this };
        if (editor.ShowDialog() == true) HasChanges = true;
        await LoadDeploymentsAsync();
    });

    private void EditClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (DeploymentGrid.SelectedItem is not DeploymentEntry entry) return;
        _operation.Run(async _ =>
        {
            var editor = new DeploymentEditorWindow(entry.Definition, store: _store, imports: _imports, profiles: _profiles) { Owner = this };
            if (editor.ShowDialog() == true) HasChanges = true;
            await LoadDeploymentsAsync();
        });
    }

    private void DeploymentDoubleClicked(object sender, System.Windows.Input.MouseButtonEventArgs eventArgs) => EditClicked(sender, eventArgs);
    private void ProfilesClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => _operation.Run(async _ =>
    {
        new ProfileManagerWindow(_profiles, _imports, _store) { Owner = this }.ShowDialog();
        await LoadDeploymentsAsync();
    });

    private void CloseClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => Close();
}
