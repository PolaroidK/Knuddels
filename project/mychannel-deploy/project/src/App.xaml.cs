namespace MyChannelDeploy;

public partial class App : System.Windows.Application
{
    private Mutex? _instance;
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
        _instance = new Mutex(true, "Local\\MyChannelDeploy-" + System.Security.Principal.WindowsIdentity.GetCurrent().User!.Value, out var created);
        if (!created) { Shutdown(); return; }
        var startInBackground = eventArgs.Args.Any(argument => string.Equals(argument, "--background", StringComparison.OrdinalIgnoreCase));
        var window = new MainWindow(startInBackground);
        MainWindow = window;
        window.Show();
    }
    protected override void OnExit(System.Windows.ExitEventArgs e) { _instance?.Dispose(); base.OnExit(e); }
}
