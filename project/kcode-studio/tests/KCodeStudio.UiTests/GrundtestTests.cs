using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using KCodeStudio.Tests;

namespace KCodeStudio.UiTests;

/// <summary>
/// Stufe 2: Der Editor startet, übernimmt formatierten KCode unverändert und rendert Editor, Ausgabe und Vorschau.
/// Mit KCODE_STUDIO_VORSCHAU=&lt;neue PNG-Datei&gt; speichert der Test die Aufnahme dorthin (tools/capture-preview.ps1).
/// </summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundtestTests
{
    public const string VorschauVariable = "KCODE_STUDIO_VORSCHAU";

    [Fact(DisplayName = "Editor übernimmt formatierten KCode und rendert die Vorschau")]
    public void EditorUebernimmtKCodeUndRendertVorschau() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        ui.Target = KCode.Thema;
        const string imported = "°RR°°11°_Hallo_°r°\r\n\r\n\"Welt\" °>Linktext|https://knuddels.de/<°";
        ui.Import(imported);
        KCode.Equal(imported, ui.Output(), "Import: Formatierungen, Leerzeile und Link erhalten");

        ui.Import("°RR°°20°_Willkommen_°r°\r\n\r\nGrüße aus #CHANNELNAME\r\n\"Besuche\" °>unsere Webseite|https://knuddels.de/<°");
        var output = ui.Field<TextBox>("_kcodeOutput");
        output.Text = ui.Output();
        ui.Invoke("UpdateOutputDescription", KCode.Thema);
        ui.Field<RichTextBox>("_preview").Document = ui.Preview(KCode.Thema);
        ui.Invoke("ApplyPreviewBackground");

        var content = (FrameworkElement)ui.Window.Content;
        ui.Window.Content = null;
        var renderRoot = new Border { Background = ui.Window.Background, Child = content };
        TextElement.SetFontFamily(renderRoot, ui.Window.FontFamily);
        TextElement.SetFontSize(renderRoot, ui.Window.FontSize);
        TextElement.SetForeground(renderRoot, ui.Window.Foreground);
        renderRoot.Measure(new Size(1080, 800));
        renderRoot.Arrange(new Rect(0, 0, 1080, 800));
        renderRoot.UpdateLayout();
        var bitmap = new RenderTargetBitmap(1080, 800, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(renderRoot);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var image = new MemoryStream();
        encoder.Save(image);
        Assert.True(image.Length > 10000, "Die Vorschau ist keine vollständige Aufnahme.");

        var target = Environment.GetEnvironmentVariable(VorschauVariable);
        if (string.IsNullOrEmpty(target)) return;
        var path = Path.GetFullPath(target);
        Assert.True(path.EndsWith(".png", StringComparison.OrdinalIgnoreCase), "PNG-Ziel erforderlich.");
        using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write);
        image.Position = 0;
        image.CopyTo(file);
    });
}

/// <summary>Stufe 1: Zeichengrenzen der MyChannel-Ziele, gezählt mit Windows-Zeilenenden und ohne Kürzung.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class ZeichengrenzenTests
{
    [Theory(DisplayName = "Zeichenzähler meldet Grenzwerte ohne zu kürzen")]
    [InlineData("MyChannel-Thema", 250)]
    [InlineData("Channelinfo / Zusatzinfo", 2000)]
    public void ZaehlerMeldetGrenzwerte(string name, int maximum) => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        var target = KCode.Profil(name);
        var output = ui.Field<TextBox>("_kcodeOutput");
        var hint = ui.Field<TextBlock>("_outputDescription");
        foreach (var length in new[] { maximum - 1, maximum, maximum + 1 })
        {
            output.Text = new string('a', length - 2) + "\r\nb";
            ui.Invoke("UpdateOutputDescription", target);
            KCode.Equal(true, hint.Text.Contains($"{length} / {maximum} Zeichen"), name + ": Zähler mit CRLF");
            KCode.Equal(length > maximum, hint.Text.Contains("überschritten"), name + ": Grenzwert");
            KCode.Equal(length + 1, output.Text.Length, name + ": keine Kürzung");
        }
    });

    [Fact(DisplayName = "Andere Ziele zeigen keinen MyChannel-Hinweis")]
    public void AndereZieleOhneMyChannelHinweis() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        ui.Invoke("UpdateOutputDescription", KCode.Profil("Bot-Nachricht"));
        KCode.Equal(false, ui.Field<TextBlock>("_outputDescription").Text.Contains("MyChannel"), "Kein MyChannel-Hinweis in anderen Zielen");
    });
}
