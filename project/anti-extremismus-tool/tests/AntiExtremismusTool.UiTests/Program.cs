using System.Windows;
using System.Windows.Threading;
using AntiExtremismusTool;

/// <summary>
/// Einstieg für die Vorschauaufnahme (tools/capture-preview.ps1): --screenshot-output &lt;png&gt; nimmt die echte WPF-Ansicht
/// mit synthetischem Text auf. Die Tests selbst laufen über dotnet test und nutzen diesen Einstieg nicht.
/// </summary>
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args is not ["--screenshot-output", var output])
        {
            Console.Error.WriteLine("Aufruf: --screenshot-output <png>. Die Tests laufen über dotnet test.");
            return 2;
        }
        var app = new App();
        app.InitializeComponent();
        app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(Dispatcher.CurrentDispatcher));
        return ScreenshotCapture.Run(app, output);
    }
}
