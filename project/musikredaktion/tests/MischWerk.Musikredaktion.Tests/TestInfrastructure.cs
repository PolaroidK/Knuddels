using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Services;

// Gemeinsame Hilfsmittel des synthetischen Prüfprogramms: Prüfprotokoll,
// simulierte HTTP-Antworten, WPF-Prüfumgebung und Aufnahmen.
internal static partial class Program
{
    private sealed class TestApp : App
    {
        protected override void OnStartup(StartupEventArgs e) { }
        internal Action<Window>? SignOutHandler;
        internal override void SignOut(Window currentWindow)
        {
            if (SignOutHandler is not null) SignOutHandler(currentWindow);
            else currentWindow.Close();
        }
    }

    private static int _checks;
    private static readonly FirebaseOptions Options = new("test-key", "test-project", "(default)");
    private static readonly FirebaseSession Session = new("test-user", "test-id", "test-refresh", DateTimeOffset.UtcNow.AddHours(1), "person@example.invalid");
    private static string _root = "";

    private static void Check(bool condition, string description)
    {
        if (!condition) throw new Exception(description);
        _checks++;
        Console.WriteLine("OK: " + description);
        if (Directory.Exists(_root)) File.AppendAllText(Path.Combine(_root, "Prüfprotokoll.txt"), "OK: " + description + Environment.NewLine);
    }

    private static HttpResponseMessage Json(object data, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(JsonSerializer.Serialize(data), Encoding.UTF8, "application/json") };

    private sealed class Handler(Func<HttpRequestMessage, Task<HttpResponseMessage>> reply) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => reply(request);
    }

    private static MusicScanResult Scan(IEnumerable<ScannedTrack> tracks, bool complete = true) =>
        new(tracks.ToArray(), complete, true, false, 0, 0, 0, []);

    /// <summary>Führt WPF-Prüfungen in einer eigenen Anwendung mit dem Produktdesign aus.</summary>
    private static int WithWpfApp(Action body, string? summary = null)
    {
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        body();
        app.Shutdown();
        if (summary is not null) Console.WriteLine($"{_checks} {summary} Ausgaben: {_root}");
        return 0;
    }

    private static int Run(Func<Task> audit) { audit().GetAwaiter().GetResult(); return 0; }
    private static int Run(Action audit) { audit(); return 0; }

    private static void Render(FrameworkElement element, string name)
    {
        element.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
        element.UpdateLayout();
        if (name.StartsWith("musikredaktion-", StringComparison.Ordinal))
        {
            string personal = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var texts = VisualChildren<TextBlock>(element).Where(t => t.IsVisible).Select(t => t.Text)
                .Concat(VisualChildren<TextBox>(element).Where(t => t.IsVisible).Select(t => t.Text));
            if (texts.Any(text => text.Contains(personal, StringComparison.OrdinalIgnoreCase)))
                throw new InvalidOperationException("Die Aufnahme enthält einen persönlichen Profilpfad und wird nicht veröffentlicht.");
        }
        var bitmap = new RenderTargetBitmap((int)Math.Ceiling(element.ActualWidth), (int)Math.Ceiling(element.ActualHeight), 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(element);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var file = File.Create(Path.Combine(_root, name + ".png"));
        encoder.Save(file);
    }
}
