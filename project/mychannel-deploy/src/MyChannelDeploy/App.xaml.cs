namespace MyChannelDeploy;

public partial class App : System.Windows.Application
{
    private Mutex? _instance;
    private Mutex? _legacyInstance;
    protected override void OnStartup(System.Windows.StartupEventArgs eventArgs)
    {
        base.OnStartup(eventArgs);
        if (eventArgs.Args is ["--capture-preview", var target])
        {
            var previewWindow = new MainWindow(preview: true);
            previewWindow.PopulatePreview();
            previewWindow.ApplyTemplate();
            var content = (System.Windows.FrameworkElement)System.Windows.Media.VisualTreeHelper.GetChild(previewWindow, 0);
            content.Measure(new System.Windows.Size(1040, 760));
            content.Arrange(new System.Windows.Rect(0, 0, 1040, 760)); content.UpdateLayout();
            Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ContextIdle);
            var bitmap = new System.Windows.Media.Imaging.RenderTargetBitmap(1040, 760, 96, 96, System.Windows.Media.PixelFormats.Pbgra32);
            bitmap.Render(content);
            var encoder = new System.Windows.Media.Imaging.PngBitmapEncoder();
            encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(bitmap));
            using (var output = System.IO.File.Create(System.IO.Path.GetFullPath(target))) encoder.Save(output);
            Shutdown(); return;
        }
        var user = System.Security.Principal.WindowsIdentity.GetCurrent().User!.Value;
        _instance = new Mutex(true, Core.AppIdentity.InstanceMutexPrefix + user, out var created);
        if (!created) { Shutdown(); return; }
        // Auch die Sperre bis Version 1.1 halten: Eine noch laufende ältere Version und die neue arbeiten nie
        // gleichzeitig, und die Datenübernahme läuft nie neben einer älteren Instanz.
        _legacyInstance = new Mutex(true, Core.AppIdentity.LegacyInstanceMutexPrefix + user, out var legacyCreated);
        if (!legacyCreated) { Shutdown(); return; }
        try { Core.LegacyDataMigration.Run(); }
        catch (Exception exception) when (exception is System.IO.IOException or UnauthorizedAccessException or InvalidOperationException)
        {
            System.Windows.MessageBox.Show(
                "Die bisherigen Einstellungen konnten nicht in den neuen Datenordner übernommen werden. Sie bleiben am bisherigen Ort unverändert erhalten.\n\n" + exception.Message,
                Core.AppIdentity.DisplayName, System.Windows.MessageBoxButton.OK, System.Windows.MessageBoxImage.Error);
            Shutdown(); return;
        }
        var startInBackground = eventArgs.Args.Any(argument => string.Equals(argument, "--background", StringComparison.OrdinalIgnoreCase));
        var window = new MainWindow(startInBackground);
        MainWindow = window;
        window.Show();
    }
    protected override void OnExit(System.Windows.ExitEventArgs e) { _legacyInstance?.Dispose(); _instance?.Dispose(); base.OnExit(e); }
}
