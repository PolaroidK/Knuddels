using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using MyChannelDeploy.Core;
using Forms = System.Windows.Forms;

namespace MyChannelDeploy;

public partial class MainWindow : System.Windows.Window
{
    public ObservableCollection<DeploymentDefinition> Deployments { get; } = [];

    public ObservableCollection<PlannedAction> PreviewActions { get; } = [];

    public ObservableCollection<ActivityEntry> Activities { get; } = [];

    public ObservableCollection<DeploymentOverviewItem> DeploymentOverview { get; } = [];

    private readonly Dictionary<string, DeploymentRuntimeState> _runtimeStates = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> _deploymentStatuses = new(StringComparer.OrdinalIgnoreCase);
    private readonly Forms.NotifyIcon _trayIcon;
    private readonly bool _startInBackground;
    private bool _isBusy;
    private bool _reloading;
    private bool _shutdownReady;
    private bool _shutdownStarted;
    private System.Windows.Window? _configurationWindow;
    private Task _configurationClosed = Task.CompletedTask;
    private bool _exitRequested;
    private bool _automaticScansEnabled;
    private bool _suppressAutomaticScan;
    private bool _initializingAllDeployments;
    private readonly bool _preview;

    public MainWindow(bool startInBackground = false, bool preview = false)
    {
        InitializeComponent();
        DataContext = this;
        _startInBackground = startInBackground;
        _preview = preview;
        _trayIcon = preview ? new Forms.NotifyIcon() : CreateTrayIcon();
    }

    private async void OnLoaded(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (_preview) return;
        _automaticScansEnabled = true;
        // Finish loading the window before starting the first network request.
        // Depending on when WPF applies the initial ComboBox selection,
        // SelectionChanged can otherwise run before a selected deployment is
        // observable here. That made the initial dist/server check depend on
        // a later manual click of "Server neu abgleichen".
        await ReloadAsync(startAutomaticScan: false);
        if (_startInBackground)
        {
            Hide();
        }

        _ = Dispatcher.BeginInvoke(new Action(BeginAutomaticScanForAllDeployments),
            System.Windows.Threading.DispatcherPriority.Loaded);
    }

    private void TitleBarMouseDown(object sender, System.Windows.Input.MouseButtonEventArgs eventArgs)
    {
        if (eventArgs.ClickCount == 2)
        {
            WindowState = WindowState == System.Windows.WindowState.Maximized ? System.Windows.WindowState.Normal : System.Windows.WindowState.Maximized;
            return;
        }

        DragMove();
    }

    private void MinimizeClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => WindowState = System.Windows.WindowState.Minimized;

    private void CloseClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => Close();

    private Forms.NotifyIcon CreateTrayIcon()
    {
        var menu = new Forms.ContextMenuStrip();
        menu.Items.Add("Öffnen", null, (_, _) => Dispatcher.BeginInvoke(new Action(ShowFromTray)));
        menu.Items.Add("Beenden", null, (_, _) => Dispatcher.BeginInvoke(new Action(ExitFromTray)));
        var icon = System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath ?? System.Diagnostics.Process.GetCurrentProcess().MainModule?.FileName ?? string.Empty)
            ?? System.Drawing.SystemIcons.Application;
        var tray = new Forms.NotifyIcon
        {
            Icon = icon,
            Text = "MyChannel Deploy",
            ContextMenuStrip = menu,
            Visible = true,
        };
        tray.MouseClick += (_, eventArgs) =>
        {
            if (eventArgs.Button == Forms.MouseButtons.Left)
            {
                Dispatcher.BeginInvoke(new Action(ShowFromTray));
            }
        };
        tray.BalloonTipClicked += (_, _) => Dispatcher.BeginInvoke(new Action(ShowFromTray));
        return tray;
    }

    private void ShowFromTray()
    {
        Show();
        WindowState = System.Windows.WindowState.Normal;
        Activate();
    }

    private void ExitFromTray()
    {
        _exitRequested = true;
        _trayIcon.Visible = false;
        Close();
    }

    private async void WindowClosing(object? sender, CancelEventArgs eventArgs)
    {
        if (_preview) return;
        if (_exitRequested)
        {
            if (_shutdownReady) return;
            eventArgs.Cancel = true;
            if (_shutdownStarted) return;
            _shutdownStarted = true;
            SetBusy(true, "Beende laufende Prüfungen …");
            try
            {
                _configurationWindow?.Close();
                await _configurationClosed;
                await StopAllMonitorsAsync();
                _shutdownReady = true;
                Close();
            }
            catch (Exception error)
            {
                _shutdownStarted = false; _exitRequested = false; _trayIcon.Visible = true;
                SetBusy(false, "Beenden fehlgeschlagen: " + FtpErrorMessage.ForUser(error));
            }
            return;
        }

        eventArgs.Cancel = true;
        Hide();
        ShowNotification("Die Überwachung läuft im Infobereich weiter.", Forms.ToolTipIcon.Info);
    }

    private async void ReloadClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    { if (!_isBusy) await ReloadAsync(); }

    private void DeploymentOverviewRightClicked(object sender, System.Windows.Input.MouseButtonEventArgs eventArgs)
    {
        var row = System.Windows.Controls.ItemsControl.ContainerFromElement(
            DeploymentOverviewGrid,
            eventArgs.OriginalSource as System.Windows.DependencyObject) as System.Windows.Controls.DataGridRow;
        DeploymentOverviewGrid.SelectedItem = row?.DataContext as DeploymentOverviewItem;
    }

    private async void RescanDeploymentFromOverviewClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (_isBusy || DeploymentOverviewGrid.SelectedItem is not DeploymentOverviewItem overview)
        {
            return;
        }

        var deployment = Deployments.FirstOrDefault(item => string.Equals(item.Name, overview.Name, StringComparison.OrdinalIgnoreCase));
        if (deployment is null)
        {
            return;
        }

        DeploymentBox.SelectedItem = deployment;
        await ScanDeploymentAsync(deployment, keepWhenNotSelected: false, manageBusy: true);
    }

    private async void ProfilesClicked(object sender, System.Windows.RoutedEventArgs eventArgs) =>
        await OpenConfigurationAsync(() => new ProfileManagerWindow { Owner = this });

    private async Task OpenConfigurationAsync(Func<System.Windows.Window> create)
    {
        if (_isBusy || _shutdownStarted) return;
        SetBusy(true, "Halte laufende Prüfungen an …");
        _suppressAutomaticScan = true;
        try
        {
            await StopAllMonitorsAsync();
            if (_shutdownStarted) return;
            var dialog = _configurationWindow = create();
            var closed = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            _configurationClosed = closed.Task;
            dialog.Closed += (_, _) => closed.TrySetResult();
            dialog.ShowDialog();
            _configurationWindow = null;
            await ReloadAsync(startAutomaticScan: false);
        }
        catch (Exception error) { StatusText.Text = FtpErrorMessage.ForUser(error); }
        finally
        {
            _suppressAutomaticScan = false; SetBusy(false);
            if (!_shutdownStarted) BeginAutomaticScanForAllDeployments();
        }
    }

    private void HistoryClicked(object sender, System.Windows.RoutedEventArgs eventArgs) =>
        new ActivityHistoryWindow(SelectedDeployment?.Name) { Owner = this }.ShowDialog();

    private async void NewDeploymentClicked(object sender, System.Windows.RoutedEventArgs eventArgs) =>
        await OpenConfigurationAsync(() => new DeploymentEditorWindow { Owner = this });

    private async void ManageDeploymentsClicked(object sender, System.Windows.RoutedEventArgs eventArgs) =>
        await OpenConfigurationAsync(() => new DeploymentManagerWindow { Owner = this });

    private async void ImportClicked(object sender, System.Windows.RoutedEventArgs eventArgs) =>
        await OpenConfigurationAsync(() => new ImportWindow { Owner = this });

    private async void ProjectFolderClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        using var picker = new Forms.FolderBrowserDialog
        {
            Description = "Projektordner auswählen (enthält den dist-Ordner)",
            UseDescriptionForTitle = true,
        };
        if (picker.ShowDialog() != Forms.DialogResult.OK)
        {
            return;
        }

        var dist = Path.Combine(picker.SelectedPath, "dist");
        if (!Directory.Exists(dist))
        {
            StatusText.Text = $"Der ausgewählte Projektordner enthält keinen dist-Ordner: {dist}";
            return;
        }

        await OpenConfigurationAsync(() => new DeploymentEditorWindow(initialProject: picker.SelectedPath) { Owner = this });
    }

    private async void EditDeploymentClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (SelectedDeployment is { } deployment)
            await OpenConfigurationAsync(() => new DeploymentEditorWindow(deployment) { Owner = this });
    }

    private async void RemoveDeploymentClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (SelectedDeployment is not { } deployment)
        {
            return;
        }

        if (deployment.ImportSource is not null) { StatusText.Text = "Importierte Zuordnungen in der privaten ftp.md bearbeiten und erneut einlesen."; return; }

        if (System.Windows.MessageBox.Show(this, $"Die Zuordnung „{deployment.Name}“ entfernen? FTP-Dateien bleiben erhalten.", "Bereitstellung entfernen", System.Windows.MessageBoxButton.YesNo, System.Windows.MessageBoxImage.Warning) != System.Windows.MessageBoxResult.Yes)
        {
            return;
        }

        try
        {
            var store = new DeploymentStore();
            var settings = store.Load();
            store.Save(new DeploymentSettings(settings.Projects, settings.Deployments.Where(item => !string.Equals(item.Name, deployment.Name, StringComparison.OrdinalIgnoreCase)).ToList()));
            await ReloadAsync();
        }
        catch (Exception exception)
        {
            StatusText.Text = $"Bereitstellung konnte nicht entfernt werden: {exception.Message}";
        }
    }

    private async void ScanClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => await ScanSelectedDeploymentAsync();

    private void ActivitiesClicked(object sender, System.Windows.Input.MouseButtonEventArgs eventArgs)
    {
        var row = System.Windows.Controls.ItemsControl.ContainerFromElement(
            ActivitiesGrid,
            eventArgs.OriginalSource as System.Windows.DependencyObject) as System.Windows.Controls.DataGridRow;
        if (row?.DataContext is not ActivityEntry activity)
        {
            return;
        }

        // Each dashboard row represents a particular calendar day. Keep that
        // date when opening its detail view instead of replacing it with the
        // general "last 25" history.
        new ActivityHistoryWindow(activity.Deployment, activity.At.LocalDateTime.Date) { Owner = this }.ShowDialog();
        ActivitiesGrid.SelectedItem = null;
    }

    private void ActivitiesToolTipOpening(object sender, System.Windows.Controls.ToolTipEventArgs eventArgs)
    {
        var row = System.Windows.Controls.ItemsControl.ContainerFromElement(
            ActivitiesGrid,
            eventArgs.OriginalSource as System.Windows.DependencyObject) as System.Windows.Controls.DataGridRow;
        if (row?.DataContext is not ActivityEntry activity)
        {
            return;
        }

        try
        {
            var entries = new ActivityLogStore().ReadForDay(activity.At.LocalDateTime.Date, activity.Deployment, limit: 25);
            ActivitiesToolTipContent.Content = CreateActivityDayToolTipContent(activity, entries);
        }
        catch (IOException)
        {
            ActivitiesToolTipContent.Content = "Der Tagesverlauf ist lokal gerade nicht verfügbar.";
        }
        catch (UnauthorizedAccessException)
        {
            ActivitiesToolTipContent.Content = "Der Tagesverlauf ist lokal gerade nicht verfügbar.";
        }
    }

    private static System.Windows.Controls.StackPanel CreateActivityDayToolTipContent(ActivityEntry activity, IReadOnlyList<ActivityEntry> entries)
    {
        var panel = new System.Windows.Controls.StackPanel { MaxWidth = 520 };
        panel.Children.Add(new System.Windows.Controls.TextBlock
        {
            Text = $"{activity.At.LocalDateTime:dd.MM.yyyy} · {activity.Deployment}",
            FontWeight = System.Windows.FontWeights.SemiBold,
            Foreground = System.Windows.Media.Brushes.White,
        });

        foreach (var entry in entries)
        {
            panel.Children.Add(new System.Windows.Controls.TextBlock
            {
                Margin = new System.Windows.Thickness(0, 5, 0, 0),
                Text = $"{entry.At.LocalDateTime:HH:mm}  {entry.Outcome} · {entry.Summary}",
                TextWrapping = System.Windows.TextWrapping.Wrap,
                Foreground = System.Windows.Media.Brushes.White,
            });
        }

        panel.Children.Add(new System.Windows.Controls.TextBlock
        {
            Margin = new System.Windows.Thickness(0, 8, 0, 0),
            Text = "Klicken öffnet alle Vorgänge dieses Tages.",
            Foreground = System.Windows.Media.Brushes.LightSkyBlue,
        });

        return panel;
    }

    private async Task ScanSelectedDeploymentAsync()
    {
        if (_isBusy || SelectedDeployment is not { } deployment)
        {
            return;
        }

        await ScanDeploymentAsync(deployment, keepWhenNotSelected: false, manageBusy: true);
    }

    private async Task ScanDeploymentAsync(DeploymentDefinition deployment, bool keepWhenNotSelected, bool manageBusy)
    {
        if (deployment.ReadyFile is not null)
        {
            if (_runtimeStates.Remove(deployment.Name, out var previous)) await previous.StopMonitorAsync();
            var empty = new LocalDistSnapshot(new Dictionary<string, FileState>(), new HashSet<string>());
            var readyRuntime = new DeploymentRuntimeState(deployment.UploadDirectory!, empty, new ServerState(), []);
            _runtimeStates[deployment.Name] = readyRuntime;
            if (deployment.AutomaticUpload == true)
                readyRuntime.ReadyMonitor = new ReadyReleaseMonitor(deployment, () => FindProfile(deployment.Profile),
                    message => Dispatcher.BeginInvoke(new Action(() => SetDeploymentStatus(deployment.Name, message))),
                    completed: (actions, success) => Dispatcher.BeginInvoke(new Action(() => { RecordActivity(deployment.Name, actions, success); LoadActivities(deployment.Name); })),
                    forceServerCheck: manageBusy);
            SetDeploymentStatus(deployment.Name, deployment.AutomaticUpload == true ? "Wartet auf geprüfte Freigabe" : "Automatik deaktiviert");
            return;
        }
        if (manageBusy && _isBusy)
        {
            return;
        }

        using var scanCancellation = new CancellationTokenSource();
        try
        {
            SetDeploymentStatus(deployment.Name, "Server wird abgeglichen …");
            if (manageBusy)
            {
                SetBusy(true, "Lese lokalen dist-Ordner …");
            }
            var dist = Path.Combine(deployment.Project, "dist");
            if (File.Exists(Path.Combine(dist, "app.config"))) throw new InvalidDataException("Für diese Knuddels-UserApp ist die Releaseablage samt Freigabedatei über den lokalen Import einzurichten.");
            var snapshot = await ReadStableSnapshotWithRetriesAsync(dist, scanCancellation.Token);
            scanCancellation.Token.ThrowIfCancellationRequested();
            var profile = FindProfile(deployment.Profile);
            var remote = new FtpWebRequestRemoteTreeReader(profile, deployment.Root);
            var scanStopwatch = System.Diagnostics.Stopwatch.StartNew();
            var progress = new Progress<ScanProgress>(item =>
            {
                var remaining = item.Position < 2
                    ? string.Empty
                    : $" · noch ca. {FormatRemainingDuration(TimeSpan.FromSeconds(scanStopwatch.Elapsed.TotalSeconds * (item.Total - item.Position) / item.Position))}";
                ProgressText.Text = $"{deployment.Name}: Abgleich {item.Position}/{item.Total} – {item.RelativePath}{remaining}";
            });
            var server = await Task.Run(() => new ServerStateScanner().ScanAsync(remote, snapshot.Files, progress, scanCancellation.Token));
            scanCancellation.Token.ThrowIfCancellationRequested();
            if (!keepWhenNotSelected && !IsSelectedDeployment(deployment))
            {
                return;
            }

            var actions = snapshot.MakeSyncPlan(dist, server).ToList();
            if (_runtimeStates.Remove(deployment.Name, out var previousRuntime))
            {
                await previousRuntime.StopMonitorAsync();
            }

            var runtime = new DeploymentRuntimeState(dist, snapshot, server, actions);
            _runtimeStates[deployment.Name] = runtime;
            StartAutomaticMonitor(deployment, runtime);
            SetDeploymentStatus(deployment.Name, deployment.AutomaticUpload == true ? "Wird überwacht" : "Automatik deaktiviert");
            if (IsSelectedDeployment(deployment))
            {
                ShowPreview(actions);
            }
            ProgressText.Text = string.Empty;
            var prefix = IsSelectedDeployment(deployment) ? string.Empty : $"{deployment.Name}: ";
            StatusText.Text = actions.Count == 0
                ? $"{prefix}Server und lokaler dist-Ordner sind aktuell."
                : $"{prefix}Serverabgleich abgeschlossen: {actions.Count} Aktion(en) in der Vorschau.";
        }
        catch (Exception exception)
        {
            SetDeploymentStatus(deployment.Name, "Abgleich fehlgeschlagen");
            if (IsSelectedDeployment(deployment))
            {
                PreviewActions.Clear();
            }
            StatusText.Text = $"Serverabgleich fehlgeschlagen: {FtpErrorMessage.ForUser(exception)}";
        }
        finally
        {
            if (manageBusy)
            {
                SetBusy(false);
            }
        }
    }

    private async void DeployClicked(object sender, System.Windows.RoutedEventArgs eventArgs)
    {
        if (SelectedDeployment is not { } deployment || !_runtimeStates.TryGetValue(deployment.Name, out var runtime) || runtime.Actions.Count == 0)
        {
            return;
        }

        List<PlannedAction>? attemptedActions = null;
        try
        {
            await runtime.ExecutionGate.WaitAsync();
            SetBusy(true, "Prüfe lokalen dist-Ordner erneut …");
            var freshSnapshot = await Task.Run(() => LocalDistScanner.ReadStable(runtime.Dist));
            if (!SnapshotsEqual(runtime.Snapshot, freshSnapshot))
            {
                _runtimeStates.Remove(deployment.Name);
                PreviewActions.Clear();
                StatusText.Text = "Der lokale dist-Ordner hat sich seit dem Abgleich geändert. Bitte den Server erneut abgleichen.";
                return;
            }

            var remote = new FtpWebRequestRemoteTreeReader(FindProfile(deployment.Profile), deployment.Root);
            var progress = new Progress<PlannedAction>(item => ProgressText.Text = $"Abgeschlossen: {item.Operation} – {item.RelativePath}");
            attemptedActions = runtime.Actions.ToList();
            await Task.Run(() => new DeploymentExecutor().ExecuteAsync(attemptedActions, freshSnapshot.Files, runtime.Server, remote, progress));
            runtime.Actions = freshSnapshot.MakeSyncPlan(runtime.Dist, runtime.Server).ToList();
            RecordActivity(deployment.Name, attemptedActions, succeeded: true);
            LoadActivities(deployment.Name);
            ShowPreview(runtime.Actions);
            StatusText.Text = "Bereitstellung erfolgreich abgeschlossen.";
        }
        catch (Exception exception)
        {
            if (attemptedActions is not null)
            {
                RecordActivity(deployment.Name, attemptedActions, succeeded: false);
                LoadActivities(deployment.Name);
            }
            if (_runtimeStates.TryGetValue(deployment.Name, out var updatedRuntime))
            {
                updatedRuntime.Actions = updatedRuntime.Snapshot.MakeSyncPlan(updatedRuntime.Dist, updatedRuntime.Server).ToList();
                ShowPreview(updatedRuntime.Actions);
            }

            StatusText.Text = $"Bereitstellung abgebrochen: {FtpErrorMessage.ForUser(exception)}";
        }
        finally
        {
            SetBusy(false);
            runtime.ExecutionGate.Release();
        }
    }

    private DeploymentDefinition? SelectedDeployment => DeploymentBox.SelectedItem as DeploymentDefinition;

    private FtpProfile FindProfile(string name) => ProfileCatalog.Load().FirstOrDefault(profile => string.Equals(profile.Name, name, StringComparison.OrdinalIgnoreCase))
        ?? throw new InvalidOperationException($"Das FTP-Profil „{name}“ wurde nicht gefunden.");

    private async Task ReloadAsync(bool startAutomaticScan = true)
    {
        if (_reloading || _shutdownStarted) return;
        _reloading = true;
        var wasBusy = _isBusy;
        var wasSuppressed = _suppressAutomaticScan;
        SetBusy(true, "Lese lokale Einstellungen …");
        _suppressAutomaticScan = true;
        try
        {
            var selectedName = SelectedDeployment?.Name;
            await StopAllMonitorsAsync();
            var loaded = await Task.Run(() => (Settings: new DeploymentStore().Load(), Profiles: ProfileCatalog.Load().Count));
            if (_shutdownStarted) return;
            var settings = loaded.Settings;
            Deployments.Clear();
            foreach (var deployment in settings.Deployments)
            {
                Deployments.Add(deployment);
            }

            _runtimeStates.Clear();
            _deploymentStatuses.Clear();
            PreviewActions.Clear();
            Activities.Clear();
            DeploymentBox.SelectedItem = Deployments.FirstOrDefault(item => string.Equals(item.Name, selectedName, StringComparison.OrdinalIgnoreCase)) ?? Deployments.FirstOrDefault();
            StatusText.Text = $"{Deployments.Count} Bereitstellung(en), {loaded.Profiles} verfügbares/verfügbare FTP-Profil(e)";
            RefreshDeploymentOverview();
        }
        catch (Exception exception)
        {
            Deployments.Clear();
            _runtimeStates.Clear();
            _deploymentStatuses.Clear();
            PreviewActions.Clear();
            Activities.Clear();
            RefreshDeploymentOverview();
            StatusText.Text = $"Lokale Einstellungen konnten nicht gelesen werden: {exception.Message}";
        }
        finally
        {
            _suppressAutomaticScan = wasSuppressed;
            _reloading = false;
            SetBusy(wasBusy);
        }

        if (startAutomaticScan)
        {
            BeginAutomaticScanForAllDeployments();
        }
    }

    private void BeginAutomaticScanForAllDeployments()
    {
        if (!_automaticScansEnabled || _suppressAutomaticScan || _isBusy || _initializingAllDeployments || Deployments.Count == 0)
        {
            return;
        }

        _ = InitializeAllDeploymentsAsync();
    }

    private async Task InitializeAllDeploymentsAsync()
    {
        _initializingAllDeployments = true;
        try
        {
            // Each named deployment carries its own project, FTP profile, and
            // target root. Initializing all of them makes the selection a UI
            // concern only; it never determines where a watcher deploys.
            // The shared hosting FTP service rejects overlapping passive data
            // channels intermittently. A first baseline is read-only but must
            // be complete, so queue it globally instead of risking failed
            // scans and another full retry for every target.
            SetBusy(true, "Prüfe FTP-Ziele nacheinander …");
            using var scanGate = new SemaphoreSlim(1);
            var scans = Deployments
                .Where(deployment => !_runtimeStates.ContainsKey(deployment.Name))
                .Select(async deployment =>
                {
                    await scanGate.WaitAsync();
                    try
                    {
                        await ScanDeploymentAsync(deployment, keepWhenNotSelected: true, manageBusy: false);
                    }
                    finally
                    {
                        scanGate.Release();
                    }
                });
            await Task.WhenAll(scans);
        }
        finally
        {
            _initializingAllDeployments = false;
            StatusText.Text = "Überwachung eingerichtet. Aktuellen Stand je Zuordnung oben prüfen.";
            SetBusy(false);
            ShowPreviewForSelection();
            RefreshDeploymentOverview();
        }
    }

    private void BeginAutomaticScanForSelection()
    {
        if (!_automaticScansEnabled || _suppressAutomaticScan || _isBusy || SelectedDeployment is null)
        {
            return;
        }

        // A confirmed server state is kept only in memory, but it belongs to
        // this deployment for the lifetime of the app. Returning to a profile
        // must therefore be instant instead of re-reading its whole FTP tree.
        if (_runtimeStates.ContainsKey(SelectedDeployment.Name))
        {
            ShowPreviewForSelection();
            return;
        }

        _ = ScanSelectedDeploymentAsync();
    }

    private bool IsSelectedDeployment(DeploymentDefinition deployment) =>
        SelectedDeployment is { } selected
        && string.Equals(selected.Name, deployment.Name, StringComparison.OrdinalIgnoreCase);

    private void ShowPreviewForSelection()
    {
        if (SelectedDeployment is { } deployment && _runtimeStates.TryGetValue(deployment.Name, out var runtime))
        {
            ShowPreview(runtime.Actions);
        }
        else
        {
            PreviewActions.Clear();
        }

        LoadActivities(SelectedDeployment?.Name);
    }

    private void ShowPreview(IEnumerable<PlannedAction> actions)
    {
        PreviewActions.Clear();
        foreach (var action in actions)
        {
            PreviewActions.Add(action);
        }
    }

    private void SetBusy(bool busy, string? status = null)
    {
        _isBusy = busy;
        if (status is not null)
        {
            StatusText.Text = status;
        }

        UpdateButtons();
    }

    private static string FormatRemainingDuration(TimeSpan duration)
    {
        var roundedSeconds = Math.Max(1, (int)Math.Ceiling(duration.TotalSeconds));
        return roundedSeconds >= 60
            ? $"{roundedSeconds / 60} Min. {roundedSeconds % 60:D2} Sek."
            : $"{roundedSeconds} Sek.";
    }

    private async Task<LocalDistSnapshot> ReadStableSnapshotWithRetriesAsync(string distDirectory, CancellationToken cancellationToken)
    {
        const int maximumAttempts = 5;
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await Task.Run(() => LocalDistScanner.ReadStable(distDirectory), cancellationToken);
            }
            catch (IOException) when (attempt < maximumAttempts)
            {
                ProgressText.Text = $"Lokaler Build noch aktiv – prüfe erneut ({attempt + 1}/{maximumAttempts}) …";
            }
            catch (UnauthorizedAccessException) when (attempt < maximumAttempts)
            {
                ProgressText.Text = $"Lokaler Build noch aktiv – prüfe erneut ({attempt + 1}/{maximumAttempts}) …";
            }

            await Task.Delay(TimeSpan.FromMilliseconds(750), cancellationToken);
        }
    }

    private void UpdateButtons()
    {
        ManageButton.IsEnabled = !_isBusy;
        RescanButton.IsEnabled = !_isBusy;
        ImportButton.IsEnabled = !_isBusy;
    }

    private static bool SnapshotsEqual(LocalDistSnapshot first, LocalDistSnapshot second) =>
        first.Files.Count == second.Files.Count
        && first.Files.All(item => second.Files.TryGetValue(item.Key, out var value) && value == item.Value)
        && first.Directories.SetEquals(second.Directories);

    private static void RecordActivity(string deployment, IEnumerable<PlannedAction> actions, bool succeeded)
    {
        try
        {
            new ActivityLogStore().Append(deployment, actions, succeeded);
        }
        catch (IOException)
        {
            // An unavailable local log must never change deployment success.
        }
        catch (UnauthorizedAccessException)
        {
            // An unavailable local log must never change deployment success.
        }
    }

    private void LoadActivities(string? deployment)
    {
        Activities.Clear();
        try
        {
            foreach (var entry in new ActivityLogStore().ReadForDay(DateTime.Today, deployment: null, limit: 12))
            {
                Activities.Add(entry);
            }
        }
        catch (IOException)
        {
            // The history panel stays empty when the local log is unavailable.
        }
        catch (UnauthorizedAccessException)
        {
            // The history panel stays empty when the local log is unavailable.
        }
    }

    private void SetDeploymentStatus(string deploymentName, string status)
    {
        _deploymentStatuses[deploymentName] = status;
        RefreshDeploymentOverview();
    }

    private void RefreshDeploymentOverview()
    {
        DeploymentOverview.Clear();
        var automatic = Deployments.Where(deployment => deployment.AutomaticUpload == true).ToList();
        var active = automatic.Count(deployment => _runtimeStates.TryGetValue(deployment.Name, out var runtime) && (runtime.Monitor is not null || runtime.ReadyMonitor is not null));
        var disabled = Deployments.Count - automatic.Count;
        OverviewText.Text = automatic.Count == 0
            ? "Keine automatische Überwachung aktiviert. Aktiviere sie in „Zuordnungen verwalten“."
            : $"{active} von {automatic.Count} aktivierten Zuordnungen werden überwacht" + (disabled > 0 ? $" · {disabled} pausiert" : string.Empty) + ".";

        foreach (var deployment in Deployments)
        {
            var monitoring = deployment.AutomaticUpload == true
                ? _runtimeStates.TryGetValue(deployment.Name, out var runtime) && (runtime.Monitor is not null || runtime.ReadyMonitor is not null) ? "Aktiv" : "Wird vorbereitet"
                : "Aus";
            var status = _deploymentStatuses.TryGetValue(deployment.Name, out var knownStatus)
                ? knownStatus
                : deployment.AutomaticUpload == true ? "Wartet auf ersten Abgleich" : "Automatik deaktiviert";
            DeploymentOverview.Add(new DeploymentOverviewItem(deployment.Name, monitoring, status, deployment.Root));
        }
    }

    private void StartAutomaticMonitor(DeploymentDefinition deployment, DeploymentRuntimeState runtime)
    {
        if (deployment.AutomaticUpload != true)
        {
            return;
        }

        var monitor = new StableDistMonitor(runtime.Dist, runtime.Snapshot);
        runtime.Monitor = monitor;
        monitor.StableSnapshotAvailable += (_, snapshot) => Dispatcher.BeginInvoke(new Action(() => _ = DeployStableSnapshotAsync(deployment.Name, snapshot)));
        monitor.Start();
    }

    private async Task DeployStableSnapshotAsync(string deploymentName, LocalDistSnapshot snapshot)
    {
        if (!_runtimeStates.TryGetValue(deploymentName, out var runtime) || runtime.Monitor is null || _isBusy)
        {
            runtime?.Monitor?.Retry();
            return;
        }

        await runtime.ExecutionGate.WaitAsync();
        try
        {
            if (_isBusy || !_runtimeStates.TryGetValue(deploymentName, out var current) || !ReferenceEquals(current, runtime))
            {
                runtime.Monitor.Retry();
                return;
            }

            SetBusy(true, $"Automatische Prüfung: {deploymentName}");
            var actions = snapshot.MakeSyncPlan(runtime.Dist, runtime.Server).ToList();
            if (actions.Count > 0)
            {
                SetDeploymentStatus(deploymentName, "Änderungen werden bereitgestellt …");
                var deployment = Deployments.FirstOrDefault(item => string.Equals(item.Name, deploymentName, StringComparison.OrdinalIgnoreCase))
                    ?? throw new InvalidOperationException("Die automatische Bereitstellung wurde entfernt.");
                var remote = new FtpWebRequestRemoteTreeReader(FindProfile(deployment.Profile), deployment.Root);
                var progress = new Progress<PlannedAction>(item => ProgressText.Text = $"Automatisch abgeschlossen: {item.Operation} – {item.RelativePath}");
                await Task.Run(() => new DeploymentExecutor().ExecuteAsync(actions, snapshot.Files, runtime.Server, remote, progress));
                RecordActivity(deploymentName, actions, succeeded: true);
                LoadActivities(deploymentName);
                ShowNotification($"Automatisch bereitgestellt: {deploymentName}", Forms.ToolTipIcon.Info);
            }

            runtime.Snapshot = snapshot;
            runtime.Actions = snapshot.MakeSyncPlan(runtime.Dist, runtime.Server).ToList();
            runtime.Failures = 0;
            runtime.Monitor.Acknowledge(snapshot);
            SetDeploymentStatus(deploymentName, actions.Count == 0 ? "Wird überwacht" : "Wird überwacht · zuletzt bereitgestellt");
            if (SelectedDeployment is { } selected && string.Equals(selected.Name, deploymentName, StringComparison.OrdinalIgnoreCase))
            {
                ShowPreview(runtime.Actions);
            }

            StatusText.Text = actions.Count == 0 ? $"Automatische Prüfung aktuell: {deploymentName}" : $"Automatisch bereitgestellt: {deploymentName}";
        }
        catch (Exception exception)
        {
            SetDeploymentStatus(deploymentName, "Automatische Bereitstellung fehlgeschlagen");
            runtime.Failures++;
            RecordActivity(deploymentName, snapshot.MakeSyncPlan(runtime.Dist, runtime.Server), succeeded: false);
            LoadActivities(deploymentName);
            StatusText.Text = $"Automatische Bereitstellung fehlgeschlagen: {FtpErrorMessage.ForUser(exception)}";
            ShowNotification($"Automatische Bereitstellung fehlgeschlagen: {deploymentName}", Forms.ToolTipIcon.Error);
            ScheduleRetry(runtime);
        }
        finally
        {
            SetBusy(false);
            runtime.ExecutionGate.Release();
        }
    }

    private static void ScheduleRetry(DeploymentRuntimeState runtime)
    {
        var seconds = runtime.Failures switch
        {
            <= 1 => 5,
            2 => 15,
            3 => 60,
            _ => 300,
        };
        _ = Task.Run(async () =>
        {
            await Task.Delay(TimeSpan.FromSeconds(seconds));
            runtime.Monitor?.Retry();
        });
    }

    private void ShowNotification(string message, Forms.ToolTipIcon icon) =>
        _trayIcon.ShowBalloonTip(5000, "MyChannel Deploy", message, icon);

    internal static Task StopMonitorsOffThreadAsync(params IAsyncDisposable[] monitors) => Task.Run(async () =>
    {
        foreach (var monitor in monitors) await monitor.DisposeAsync().ConfigureAwait(false);
    });

    private Task StopAllMonitorsAsync() => Task.WhenAll(_runtimeStates.Values.ToArray().Select(runtime => runtime.StopMonitorAsync()));

    private void WindowClosed(object? sender, EventArgs eventArgs)
    {
        _trayIcon.Visible = false;
        _trayIcon.Dispose();
    }

    private sealed class DeploymentRuntimeState(string dist, LocalDistSnapshot snapshot, ServerState server, List<PlannedAction> actions)
    {
        public string Dist { get; } = dist;
        public LocalDistSnapshot Snapshot { get; set; } = snapshot;
        public ServerState Server { get; } = server;
        public List<PlannedAction> Actions { get; set; } = actions;
        public StableDistMonitor? Monitor { get; set; }
        public ReadyReleaseMonitor? ReadyMonitor { get; set; }
        public SemaphoreSlim ExecutionGate { get; } = new(1, 1);
        public int Failures { get; set; }

        private Task _stopping = Task.CompletedTask;
        public Task StopMonitorAsync()
        {
            var ready = ReadyMonitor; ReadyMonitor = null;
            var monitor = Monitor; Monitor = null;
            if (ready is null && monitor is null) return _stopping;
            return _stopping = StopMonitorsOffThreadAsync(new IAsyncDisposable?[] { ready, monitor }.OfType<IAsyncDisposable>().ToArray());
        }
    }

    public sealed record DeploymentOverviewItem(string Name, string Monitoring, string Status, string Target);

    public void PopulatePreview()
    {
        if (!_preview) throw new InvalidOperationException("Vorschaudaten benötigen einen isolierten Vorschaustart.");
        DeploymentOverview.Add(new("Beispiel-App", "Aktiv", "Freigabe erfolgreich bereitgestellt", "/ftp/beispiel-app"));
        DeploymentOverview.Add(new("Zweite Beispiel-App", "Aktiv", "Wartet auf geprüfte Freigabe", "/ftp/zweites-beispiel"));
        DeploymentOverview.Add(new("Dritte Beispiel-App", "Pausiert", "Zugangsdaten noch offen", "/ftp/drittes-beispiel"));
        DeploymentOverview.Add(new("Vierte Beispiel-App", "Aktiv", "Freigabe bereits bereitgestellt", "/ftp/viertes-beispiel"));
        DeploymentOverview.Add(new("Fünfte Beispiel-App", "Aktiv", "Freigabe erfolgreich bereitgestellt", "/ftp/fuenftes-beispiel"));
        Activities.Add(new(DateTimeOffset.Now, "Beispiel-App", "Hochgeladen: 32 · Ordner angelegt: 2 · Dateien entfernt: 10 · Ordner entfernt: 3", "Erfolgreich"));
        Activities.Add(new(DateTimeOffset.Now.AddMinutes(-15), "Zweite Beispiel-App", "Hochgeladen: 6 · Dateien entfernt: 22 · Ordner entfernt: 2", "Erfolgreich"));
        StatusText.Text = "Alle Uploads verwenden vollständig geprüfte Freigaben.";
    }
}
