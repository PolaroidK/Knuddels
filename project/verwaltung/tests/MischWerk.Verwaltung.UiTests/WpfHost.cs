using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;
using MischWerk.Verwaltung.Tests;
using MischWerk.Verwaltung.Views;

[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace MischWerk.Verwaltung.UiTests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundtest = "Grundtest";
    public const string Oberflaeche = "Funktion:oberflaeche";
}

/// <summary>
/// Eine einzige WPF-Anwendung mit der zentralen Stildatei der Verwaltung auf einem eigenen STA-Thread für alle
/// Oberflächentests. Die Tests laufen als Dispatcher-Vorgänge; await setzt auf demselben Thread fort, sodass die
/// asynchronen Ereignisse der Ansichten zwischen den Prüfschritten weiterlaufen. Ausschließlich synthetische Konten
/// aus FixtureBackend, kein Netzwerktransport und keine Produktionssitzung.
/// </summary>
internal static class WpfHost
{
    static readonly Lazy<Dispatcher> dispatcher = new(Start);

    public static Task Run(Func<Task> test) => dispatcher.Value.InvokeAsync(test).Task.Unwrap();

    static Dispatcher Start()
    {
        var ready = new TaskCompletionSource<Dispatcher>();
        var thread = new Thread(() =>
        {
            try
            {
                var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
                app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("pack://application:,,,/MischWerk.Verwaltung;component/Design/Colors.xaml") });
                ready.SetResult(Dispatcher.CurrentDispatcher);
            }
            catch (Exception error) { ready.SetException(error); return; }
            Dispatcher.Run();
        }) { IsBackground = true, Name = "WPF-Testhost" };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return ready.Task.GetAwaiter().GetResult();
    }
}

/// <summary>Hauptfenster mit synthetischem Backend; Rechte- und DJ-Ansicht sind wie nach der Anmeldung geladen.</summary>
internal sealed class Arbeitsplatz : IDisposable
{
    readonly bool _ownsBackend;
    public FixtureBackend Backend { get; }
    public AdministrationClient Client { get; }
    public MainWindow Window { get; }
    public FrameworkElement Root => (FrameworkElement)Window.Content;
    public PermissionsView Permissions => (PermissionsView)Window.FindName("PermissionsWorkspace");
    public DjAccessView Dj => (DjAccessView)Window.FindName("DjWorkspace");
    public ComboBox AccountSelector => (ComboBox)Permissions.FindName("AccountSelector");
    public PermissionAccountList Accounts => new(AccountSelector);

    Arbeitsplatz(FixtureBackend? backend)
    {
        _ownsBackend = backend is null;
        Backend = backend ?? new FixtureBackend();
        Client = Backend.Client();
        Window = new MainWindow(Client, null, "inhaber@example.invalid");
    }

    /// <summary>Öffnet ein neues Hauptfenster; mit einem vorhandenen Backend entspricht das einem Neustart mit erhaltenem Serverstand.</summary>
    public static async Task<Arbeitsplatz> OpenAsync(FixtureBackend? backend = null, bool withDj = false)
    {
        var place = new Arbeitsplatz(backend);
        Assert.True(await place.Permissions.InitializeAsync(place.Client, null), "Rechteoberfläche wurde nicht initialisiert.");
        if (withDj) await place.Dj.RefreshAsync();
        return place;
    }

    public async Task SelectAsync(Func<PermissionAccount, bool> account)
    {
        AccountSelector.SelectedItem = Accounts.Items.Single(account);
        await Task.Delay(10);
    }

    public static async Task Click(FrameworkElement scope, string name, int delay = 20)
    {
        ((Button)scope.FindName(name)).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        await Task.Delay(delay);
    }

    public void Dispose()
    {
        Window.Close();
        Client.Dispose();
        if (_ownsBackend) Backend.Dispose();
    }
}

/// <summary>Aktuelle Kontenliste einer Kontoauswahl.</summary>
internal readonly struct PermissionAccountList(ComboBox selector)
{
    public PermissionAccount[] Items => ((IEnumerable<PermissionAccount>)selector.ItemsSource).ToArray();
}

/// <summary>Layout- und Aufnahmehelfer für echte WPF-Elemente.</summary>
internal static class Oberflaeche
{
    public static void Layout(FrameworkElement element, Size size)
    {
        element.Measure(size); element.Arrange(new Rect(size)); element.UpdateLayout();
    }

    public static Rect Bounds(FrameworkElement element, Visual ancestor) => element.TransformToAncestor(ancestor).TransformBounds(new Rect(element.RenderSize));

    public static void Capture(FrameworkElement root, string path, Size size)
    {
        Layout(root, size);
        var bitmap = new RenderTargetBitmap((int)size.Width, (int)size.Height, 96, 96, PixelFormats.Pbgra32); bitmap.Render(root);
        var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var file = File.Create(path); encoder.Save(file);
    }
}
