using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Windows;
using System.Windows.Threading;
using MyChannelDeploy;
using MyChannelDeploy.Core;

internal static class ResponsivenessTests
{
    internal static void Run(string root, string source, ImportStore imports, ProfileStore profiles, DeploymentStore deployments)
    {
        using (var monitor = new SlowMonitor())
        {
            var stopped = MainWindow.StopMonitorsOffThreadAsync(monitor);
            Check(monitor.Started.Wait(TimeSpan.FromSeconds(1)), "Der künstlich langsame Monitor muss angehalten werden.");
            Pulse(); Check(!stopped.IsCompleted, "Die Oberfläche muss während des Anhaltens reagieren.");
            monitor.Release.Set(); UiContractTests.WaitForTask(stopped);
        }
        var mutexName = "Local\\MyChannelImport-" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(source.ToUpperInvariant())));
        using var acquired = new ManualResetEventSlim(); using var release = new ManualResetEventSlim();
        var holder = new Thread(() => { using var mutex = new Mutex(false, mutexName); mutex.WaitOne(); acquired.Set(); release.Wait(); mutex.ReleaseMutex(); });
        holder.Start(); Check(acquired.Wait(TimeSpan.FromSeconds(1)), "Die synthetische Dateisperre muss bereit sein.");
        try
        {
            var manager = UiContractTests.Offscreen(new ProfileManagerWindow(profiles, imports, deployments));
            manager.Show(); UiContractTests.WaitForOperation(manager);
            manager.ProfileList.SelectedItem = manager.ProfileList.Items.Cast<ProfileManagerWindow.ProfileEntry>().Single(p => p.Imported && p.Profile.Name == "Konto");
            manager.PasswordBox.Password = "nicht-übernehmen";
            var before = File.ReadAllBytes(source);
            UiContractTests.Click(manager, "In ftp.md speichern");
            Pulse(); Check(!manager.PendingOperation.IsCompleted && manager.IsEnabled, "Die Dateisperre darf das Fenster nicht einfrieren.");
            manager.Close(); UiContractTests.WaitForOperation(manager);
            Check(File.ReadAllBytes(source).SequenceEqual(before), "Abbruch während einer Schreibsperre muss die Quelle unverändert lassen.");
            Check(!Directory.EnumerateFiles(root, "*.tmp").Any(), "Abbruch darf keine Klartextkopien hinterlassen.");
        }
        finally { release.Set(); holder.Join(); }

        var stored = imports.Load()!; var project = stored.Projects.First(p => p.Name == "Test-App");
        using var entered = new ManualResetEventSlim(); using var callbackEntered = new ManualResetEventSlim();
        Task<IReadOnlyList<string>> SlowTargets(FtpProfile profile, CancellationToken token)
        {
            using var registration = token.Register(() => { callbackEntered.Set(); Thread.Sleep(350); });
            entered.Set(); token.WaitHandle.WaitOne(TimeSpan.FromSeconds(3));
            // Das Abbruchsignal kommt vor den Rückrufen. Ohne dieses Warten könnte die Registrierung vor ihrem Rückruf enden.
            if (token.IsCancellationRequested) callbackEntered.Wait(TimeSpan.FromSeconds(3));
            token.ThrowIfCancellationRequested();
            return Task.FromResult<IReadOnlyList<string>>([project.Target]);
        }
        var definition = new DeploymentDefinition(project.Name, project.Project, project.Profile!, project.Target, false,
            project.UploadDirectory, project.ReadyFile, project.AppName, source, stored.Sha256);
        var editor = UiContractTests.Offscreen(new DeploymentEditorWindow(definition, store: deployments, imports: imports, profiles: profiles, targets: SlowTargets));
        editor.Show(); UiContractTests.WaitForOperation(editor);
        var original = File.ReadAllBytes(source);
        editor.AutomaticUploadBox.IsChecked = true;
        UiContractTests.Click(editor, "In ftp.md speichern");
        Pulse();
        Check(entered.Wait(TimeSpan.FromSeconds(1)), "Die künstlich langsame FTP-Prüfung muss begonnen haben.");
        Pulse(); Check(!editor.PendingOperation.IsCompleted, "Die Oberfläche muss während einer FTP-Prüfung reagieren.");
        editor.Close(); Pulse();
        UiContractTests.WaitForOperation(editor);
        Check(callbackEntered.IsSet && File.ReadAllBytes(source).SequenceEqual(original), "Auch ein langsamer FTP-Abbruch darf weder UI noch Quelle blockieren.");
        Console.WriteLine("PASS: Dispatcher bleibt bei langsamem Monitorstopp, Dateisperre und FTP-Prüfung samt Abbruch bedienbar");
    }

    private static void Pulse()
    {
        var ran = false;
        Dispatcher.CurrentDispatcher.BeginInvoke(new Action(() => ran = true));
        Dispatcher.CurrentDispatcher.Invoke(() => { }, DispatcherPriority.ContextIdle);
        Check(ran, "Der Dispatcher muss Eingaben während der Hintergrundarbeit verarbeiten.");
    }
    private static void Check(bool value, string message) { if (!value) throw new InvalidOperationException(message); }
    private sealed class SlowMonitor : IAsyncDisposable, IDisposable
    {
        internal ManualResetEventSlim Started { get; } = new();
        internal ManualResetEventSlim Release { get; } = new();
        public ValueTask DisposeAsync() { Started.Set(); Release.Wait(); return ValueTask.CompletedTask; }
        public void Dispose() { Release.Set(); Started.Dispose(); Release.Dispose(); }
    }
}
