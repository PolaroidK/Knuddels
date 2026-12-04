using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Imaging;
using MischWerk.Verwaltung.Views;
using static MischWerk.Verwaltung.UiTests.Oberflaeche;

namespace MischWerk.Verwaltung.UiTests;

/// <summary>
/// Stufe 3 (oberflaeche): Vorschaubilder der echten Ansichten mit synthetischen Daten. Ziel ist der absolute Ordner aus
/// VERWALTUNG_VORSCHAU, zulässig nur project/verwaltung/docs/screenshots oder ein Ordner unter build/verwaltung/; ohne die
/// Variable entstehen die Aufnahmen in einem eigenen Prüfordner unter build/verwaltung/tests/, der danach gelöscht wird.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class VorschauTests
{
    public const string Variable = "VERWALTUNG_VORSCHAU";
    static readonly string[] Aufnahmen = ["verwaltung-uebersicht.png", "verwaltung-berechtigungen.png", "verwaltung-profilzuordnung.png", "verwaltung-inhaberrechte.png",
        "verwaltung-dj-zugaenge.png", "verwaltung-wunschregie.png", "verwaltung-konto-anlegen.png", "verwaltung-anmeldung.png"];

    /// <summary>Zulässig sind nur absolute Ziele in den beiden vorgesehenen Ablagen.</summary>
    internal static string ValidateScreenshotTarget(string target, string repositoryRoot)
    {
        if (!Path.IsPathFullyQualified(target)) throw new ArgumentException("Das Screenshot-Ziel muss ein absoluter Pfad sein: " + target);
        var full = Path.TrimEndingDirectorySeparator(Path.GetFullPath(target));
        var preview = Path.Combine(repositoryRoot, "build", "verwaltung") + Path.DirectorySeparatorChar;
        var documentation = Path.Combine(repositoryRoot, "project", "verwaltung", "docs", "screenshots");
        if (full.StartsWith(preview, StringComparison.OrdinalIgnoreCase) || string.Equals(full, documentation, StringComparison.OrdinalIgnoreCase)) return full;
        throw new ArgumentException("Screenshots dürfen nur unter build/verwaltung/ oder nach project/verwaltung/docs/screenshots im Repository-Stamm entstehen: " + full);
    }

    [Fact(DisplayName = "Zulässige Screenshot-Ziele werden angenommen")]
    public void ZulaessigeZiele()
    {
        const string root = @"C:\Prüf Stamm";
        Assert.Equal(@"C:\Prüf Stamm\build\verwaltung\screenshots", ValidateScreenshotTarget(@"C:\Prüf Stamm\build\verwaltung\screenshots\", root));
        Assert.Equal(@"C:\Prüf Stamm\project\verwaltung\docs\screenshots", ValidateScreenshotTarget(@"C:\Prüf Stamm\project\verwaltung\docs\screenshots", root));
    }

    [Theory(DisplayName = "Unzulässige Screenshot-Ziele werden abgelehnt")]
    [InlineData("docs/screenshots")]
    [InlineData(@"build\verwaltung\screenshots")]
    [InlineData(@"C:\Prüf Stamm\build\verwaltung\..\fremd")]
    [InlineData(@"C:\Prüf Stamm\build\verwaltung")]
    [InlineData(@"C:\Prüf Stamm\project\verwaltung\docs")]
    [InlineData(@"C:\Prüf Stamm\project\verwaltung\docs\screenshots\unterordner")]
    [InlineData(@"D:\Anderswo\build\verwaltung\screenshots")]
    public void UnzulaessigeZiele(string target) => Assert.Throws<ArgumentException>(() => ValidateScreenshotTarget(target, @"C:\Prüf Stamm"));

    [Fact(DisplayName = "Vorschau rendert alle Ansichten der echten Anwendung mit synthetischen Daten")]
    public Task Vorschau() => WpfHost.Run(async () =>
    {
        var repositoryRoot = FindRepositoryRoot();
        var requested = Environment.GetEnvironmentVariable(Variable);
        var output = string.IsNullOrEmpty(requested)
            ? Path.Combine(repositoryRoot, "build", "verwaltung", "tests", "vorschau-" + Guid.NewGuid().ToString("N"))
            : ValidateScreenshotTarget(requested, repositoryRoot);
        Directory.CreateDirectory(output);
        try
        {
            using var place = await Arbeitsplatz.OpenAsync(withDj: true);
            var window = place.Window; var root = place.Root; var permissions = place.Permissions; var dj = place.Dj;
            var full = new Size(1280, 800);
            Capture(root, Path.Combine(output, "verwaltung-uebersicht.png"), full);
            await Arbeitsplatz.Click(window, "PermissionsButton");
            await place.SelectAsync(account => account.Uid == "dj-fixture");
            Capture(root, Path.Combine(output, "verwaltung-berechtigungen.png"), full);
            var tabs = (TabControl)permissions.FindName("PermissionTabs");
            tabs.SelectedItem = permissions.FindName("BindingTab"); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-profilzuordnung.png"), full);
            tabs.SelectedIndex = 0;
            await place.SelectAsync(account => account.IsOwner); await Task.Delay(10);
            Capture(root, Path.Combine(output, "verwaltung-inhaberrechte.png"), full);
            await place.SelectAsync(account => account.Uid == "dj-fixture"); await Task.Delay(10);
            await Arbeitsplatz.Click(window, "DjButton");
            var djSelector = (ComboBox)dj.FindName("AccountSelector");
            djSelector.SelectedItem = new PermissionAccountList(djSelector).Items.Single(a => a.Uid == "dj-fixture"); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-dj-zugaenge.png"), full);
            ((TabControl)dj.FindName("EditorPanel")).SelectedIndex = 1;
            Capture(root, Path.Combine(output, "verwaltung-wunschregie.png"), full);
            ((TabControl)dj.FindName("EditorPanel")).SelectedIndex = 0;
            await Arbeitsplatz.Click(window, "CreateButton");
            Capture(root, Path.Combine(output, "verwaltung-konto-anlegen.png"), full);
            var login = new LoginWindow();
            try
            {
                var content = (FrameworkElement)login.Content; content.Measure(new Size(460, double.PositiveInfinity));
                Capture(content, Path.Combine(output, "verwaltung-anmeldung.png"), new Size(460, Math.Ceiling(content.DesiredSize.Height)));
            }
            finally { login.Close(); }
            foreach (var name in Aufnahmen)
            {
                using var file = File.OpenRead(Path.Combine(output, name));
                var frame = BitmapDecoder.Create(file, BitmapCreateOptions.None, BitmapCacheOption.OnLoad).Frames[0];
                Assert.True(name == "verwaltung-anmeldung.png" ? frame.PixelWidth == 460 && frame.PixelHeight > 0 : frame.PixelWidth == 1280 && frame.PixelHeight == 800,
                    "Die Aufnahme hat nicht die vorgesehene Größe: " + name);
            }
        }
        finally { if (string.IsNullOrEmpty(requested) && Directory.Exists(output)) Directory.Delete(output, true); }
    });

    static string FindRepositoryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "agent-rules.json")) && Directory.Exists(Path.Combine(directory.FullName, "project", "verwaltung")))
                return directory.FullName;
        throw new InvalidOperationException("Der Repository-Stamm für Screenshot-Ziele wurde nicht gefunden.");
    }
}
