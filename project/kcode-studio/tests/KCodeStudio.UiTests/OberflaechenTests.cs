using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using KCodeStudio.Tests;

namespace KCodeStudio.UiTests;

/// <summary>Stufe 3: Menüfreigaben, Channelverweise, Zielwechsel, Größenmenü, Vorschau und Regenbogen im echten Editor.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaechenTests
{
    [Fact(DisplayName = "Menü-Matrix folgt dem Zielprofil ohne angesammelte Einträge")]
    public void MenueMatrixFolgtZielprofil() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        var counts = new Dictionary<string, int>();
        for (var pass = 0; pass < 3; pass++)
        {
            foreach (var target in TargetProfile.All)
            {
                ui.Target = target;
                ui.Invoke("UpdateFormatMenuAvailability");
                if (pass == 0) counts[target.Name] = ui.FormatItems.Count;
                KCode.Equal(counts[target.Name], ui.FormatItems.Count, target.Name + ": keine angesammelten Menüeinträge");
                foreach (var (item, feature) in ui.FormatItems)
                {
                    var plain = target.Name == "Webseite / Forum";
                    var app = target.Name is "Bot-Nachricht" or "UserApp-Nachricht";
                    var expected = feature switch
                    {
                        "LineBreak" => true,
                        "Components" => app,
                        "Alignment" => app || target.Name == "Profil / Wildspace",
                        "ChannelColors" => !plain && target.Name != "Profil / Wildspace",
                        "Links" => !plain && target.Name != "MyChannel-Makro",
                        "ChannelReferences" => target.Name is "MyChannel-Thema" or "Channelinfo / Zusatzinfo",
                        _ => !plain
                    };
                    KCode.Equal(expected, item.IsEnabled, $"Menü-Matrix {target.Name}: {item.Header}");
                }
                foreach (var (menu, _) in ui.SizeMenus)
                {
                    var labels = menu.Items.OfType<MenuItem>().Select(item => item.Header.ToString()).ToArray();
                    if (target == KCode.Thema)
                        KCode.Equal("Klein (11)|Groß (20)|Sehr groß (26)", string.Join("|", labels), "Themen-Größen");
                    else KCode.Equal(true, labels.Contains("Eigene Größe …"), target.Name + ": eigene Größe erhalten");
                }
            }
        }
    });

    [Theory(DisplayName = "Channelverweise bleiben bei Import und Menüeinfügung erhalten")]
    [InlineData("MyChannel-Thema")]
    [InlineData("Channelinfo / Zusatzinfo")]
    public void ChannelverweiseBleibenErhalten(string name) => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        ui.Target = KCode.Profil(name);
        const string channelCode = "_Besuche #CHANNELNAME_\r\n°RR°#ZweiterChannel°r°";
        ui.Import(channelCode);
        KCode.Equal(channelCode, ui.Output(), name + ": Channelverweise im formatierten Import");
        ui.Import("_Maskiert_ \\#CHANNELNAME");
        KCode.Equal("_Maskiert_ \\#CHANNELNAME", ui.Output(), name + ": maskierter Verweis bleibt maskiert");
        ui.Editor.Document = KCode.Document("Links: ");
        ui.Editor.Selection.Select(ui.Editor.Document.ContentEnd, ui.Editor.Document.ContentEnd);
        ui.FormatItems.Single(entry => entry.Feature == "ChannelReferences").Item.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        KCode.Equal("Links: #CHANNELNAME", ui.Output(), name + ": Channelverweis über Menü");
    });

    [Fact(DisplayName = "Zielwechsel verändert das Quelldokument nicht")]
    public void ZielwechselBehaeltQuelldokument() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        ui.Target = KCode.Thema;
        ui.Import("°RR°°11°_Hallo_°r°\r\n\r\n\"Welt\" °>Linktext|https://knuddels.de/<° #CHANNELNAME");
        var original = KCodeSerializer.Serialize(ui.Editor.Document, KCode.Thema);
        foreach (var target in TargetProfile.All) ui.Target = target;
        KCode.Equal(original, KCodeSerializer.Serialize(ui.Editor.Document, KCode.Thema), "Zielwechsel verändert Quelldokument nicht");
    });

    [Theory(DisplayName = "Größenmenü erzeugt exakten KCode")]
    [InlineData("Klein (11)", 11)]
    [InlineData("Groß (20)", 20)]
    [InlineData("Sehr groß (26)", 26)]
    public void GroessenmenueErzeugtExaktenKCode(string label, int size) => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        ui.Target = KCode.Thema;
        var normalSizeMenu = ui.SizeMenus.Single(entry => !entry.ReplaceMatching).Item;
        ui.Editor.Document = KCode.Document("Probe");
        ui.Editor.SelectAll();
        normalSizeMenu.Items.OfType<MenuItem>().Single(value => (string)value.Header == label)
            .RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        KCode.Equal($"°{size}°Probe°r°", ui.Output(), label + ": Klick erzeugt exakten KCode");
    });

    [Theory(DisplayName = "Vorschau behält Umbrüche innerhalb einer Spanne")]
    [InlineData("MyChannel-Thema")]
    [InlineData("Channelinfo / Zusatzinfo")]
    public void VorschauBehaeltUmbrueche(string name) => WpfThread.Run(() =>
    {
        var paragraph = new Paragraph(KCode.Run("A")) { TextAlignment = TextAlignment.Left };
        var span = new Span();
        span.Inlines.Add(KCode.Run("B"));
        span.Inlines.Add(new LineBreak());
        span.Inlines.Add(new LineBreak());
        span.Inlines.Add(KCode.Run("C"));
        paragraph.Inlines.Add(span);
        var document = new FlowDocument(paragraph);
        var clone = Editorfenster.CloneDocument(document, KCode.Profil(name));
        KCode.Equal(new TextRange(document.ContentStart, document.ContentEnd).Text,
            new TextRange(clone.ContentStart, clone.ContentEnd).Text, name + ": Vorschau behält Umbrüche");
    });

    [Fact(DisplayName = "Regenbogen verteilt Farben je Buchstabe und bleibt in einem Schritt rückgängig")]
    public void RegenbogenVerteiltFarben() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        var target = KCode.Thema;
        ui.Target = target;
        var rainbowItem = ui.FormatItems.Single(entry => (string)entry.Item.Header == "Regenbogen-Umlauf für Auswahl …").Item;
        var editor = ui.Editor;
        editor.Document = KCode.Document("Ab Cd");
        editor.SelectAll();
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        KCode.Equal("°[230,64,64]°A°r°°[147,230,64]°b°r° °[64,230,230]°C°r°°[147,64,230]°d°r°",
            ui.Output(), "Regenbogen: Farbwechsel pro Buchstabe über zwei Wörter");

        var previewColors = ui.Preview(target).Blocks.OfType<Paragraph>().Single().Inlines.OfType<Run>()
            .Where(run => run.Text != " ").Select(run => ((SolidColorBrush)run.Foreground).Color);
        KCode.Equal("#FFE64040|#FF93E640|#FF40E6E6|#FF9340E6", string.Join("|", previewColors), "Regenbogen: Farben in der Vorschau");

        var untouched = KCode.Run("Ab  Cd");
        editor.Document = new FlowDocument(new Paragraph(untouched));
        editor.Selection.Select(untouched.ContentStart.GetPositionAtOffset(2), untouched.ContentStart.GetPositionAtOffset(4));
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        KCode.Equal("Ab  Cd", ui.Output(), "Regenbogen: reine Leerzeichenauswahl bleibt erhalten");

        const string link = "°>Linktext|https://knuddels.de/<°";
        const string combined = "Ä";
        const string emoji = "👩‍💻";
        var first = new Run("x" + combined)
        {
            Tag = (KCodeSerializer.FormatState.Default with { Color = Colors.Red, ColorCode = "RR", HasColor = true, Size = 20, Bold = true, Italic = true }).ToTag()
        };
        var firstParagraph = new Paragraph(first);
        firstParagraph.Inlines.Add(new LineBreak());
        firstParagraph.Inlines.Add(new Run(link) { Tag = new KCodeSerializer.RawKCode(KCodeSerializer.RawKCodeKind.Link) });
        var last = KCode.Run(emoji + "By");
        editor.Document = new FlowDocument(firstParagraph);
        editor.Document.Blocks.Add(new Paragraph(new Span(last)));
        editor.Selection.Select(first.ContentStart.GetPositionAtOffset(1), last.ContentEnd.GetPositionAtOffset(-1));
        var selected = editor.Selection.Text;
        var original = ui.Output();

        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        var expected = $"°RR°°20°_\"x\"_°r°°[230,64,64]°°20°_\"{combined}\"_°r°{target.LineBreak}{link}{target.LineBreak}"
            + $"°[64,230,64]°{emoji}°r°°[64,64,230]°B°r°y";
        KCode.Equal(expected, ui.Output(), "Regenbogen: Teilmarkierung, Unicode, Formate, Umbrüche und Link");
        KCode.Equal(selected, editor.Selection.Text, "Regenbogen: Teilmarkierung bleibt erhalten");
        KCode.Equal(true, editor.CanUndo, "Regenbogen: im Editor rückgängig verfügbar");
        editor.Undo();
        KCode.Equal(original, ui.Output(), "Regenbogen: in einem Schritt rückgängig machen");
        editor.Redo();
        KCode.Equal(expected, ui.Output(), "Regenbogen: in einem Schritt wiederherstellen");
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        KCode.Equal(expected, ui.Output(), "Regenbogen: erneuter Klick verteilt dieselben Farben");
    });
}
