using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.IO;
using KCodeStudio;

internal static partial class Program
{
    private static int _checks;
    private const BindingFlags PrivateInstance = BindingFlags.NonPublic | BindingFlags.Instance;

    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Length != 0 && (args.Length != 2 || args[0] != "--screenshot-output"))
            throw new ArgumentException("Aufruf: [--screenshot-output <neue PNG-Datei>]");
        var topic = TargetProfile.All.Single(target => target.Name == "MyChannel-Thema");
        var info = TargetProfile.All.Single(target => target.Name == "Channelinfo / Zusatzinfo");
        var newLine = Environment.NewLine;
        foreach (var target in new[] { topic, info })
        {
            var document = Document("Erste Zeile", "", "Grüße", "");
            Equal("Erste Zeile" + newLine + newLine + "Grüße" + newLine,
                KCodeSerializer.Serialize(document, target), target.Name + ": Leerzeilen und letzter Umbruch");

            var paragraph = new Paragraph(Run("A")) { TextAlignment = TextAlignment.Left };
            var span = new Span();
            span.Inlines.Add(Run("B"));
            span.Inlines.Add(new LineBreak());
            span.Inlines.Add(new LineBreak());
            span.Inlines.Add(Run("C"));
            paragraph.Inlines.Add(span);
            var softBreakDocument = new FlowDocument(paragraph);
            Equal("AB" + newLine + newLine + "C", KCodeSerializer.Serialize(softBreakDocument, target),
                target.Name + ": Umschalt+Enter innerhalb einer Spanne");
            Equal("A" + newLine + "B" + newLine + "C" + newLine + "D",
                KCodeSerializer.Serialize(Document("A\r\nB\nC\rD"), target), target.Name + ": eingefügte Umbrüche");
            Equal("#CHANNELNAME", KCodeSerializer.Serialize(Document("#CHANNELNAME"), target), target.Name + ": Channelverweis");

            var formatted = Document();
            var formattedParagraph = new Paragraph();
            formattedParagraph.Inlines.Add(new Run("Farbe") { Tag = (KCodeSerializer.FormatState.Default with
                { Color = Colors.Red, ColorCode = "RR", HasColor = true, Size = 20, Bold = true, Italic = true }).ToTag() });
            formattedParagraph.Inlines.Add(new Run("°>Linktext|https://knuddels.de/<°")
                { Tag = new KCodeSerializer.RawKCode(KCodeSerializer.RawKCodeKind.Link) });
            formatted.Blocks.Add(formattedParagraph);
            Equal("°RR°°20°_\"Farbe\"_°r°°>Linktext|https://knuddels.de/<°",
                KCodeSerializer.Serialize(formatted, target), target.Name + ": Farben, Größe, Fett, Kursiv und Link");

            var clone = (FlowDocument)typeof(MainWindow).GetMethod("CloneDocument", BindingFlags.NonPublic | BindingFlags.Static)!
                .Invoke(null, [softBreakDocument, target])!;
            Equal(new TextRange(softBreakDocument.ContentStart, softBreakDocument.ContentEnd).Text,
                new TextRange(clone.ContentStart, clone.ContentEnd).Text, target.Name + ": Vorschau behält Umbrüche");
        }

        // Die anderen Ziele behalten ihre bisherige Bedeutung für Zeilenumbrüche.
        foreach (var (name, separator) in new Dictionary<string, string>
        {
            ["Channel (Desktop-App)"] = "#", ["K3 (Browserchat)"] = "#", ["Profil / Wildspace"] = "#",
            ["Bot-Nachricht"] = "°#°", ["UserApp-Nachricht"] = "°#°",
            ["MyChannel-Makro"] = newLine, ["Webseite / Forum"] = newLine
        })
        {
            var target = TargetProfile.All.Single(value => value.Name == name);
            Equal("A" + separator + "B", KCodeSerializer.Serialize(Document("A", "B"), target), name + ": Enter");
            var paragraph = new Paragraph(Run("A")) { TextAlignment = TextAlignment.Left };
            paragraph.Inlines.Add(new LineBreak());
            paragraph.Inlines.Add(Run("B"));
            Equal("A" + separator + "B", KCodeSerializer.Serialize(new FlowDocument(paragraph), target), name + ": Umschalt+Enter");
        }

        var window = new MainWindow();
        var selector = Field<ComboBox>(window, "_targetSelector");
        var editor = Field<RichTextBox>(window, "_editor");
        var menus = Field<List<(MenuItem Item, bool ReplaceMatching)>>(window, "_fontSizeMenus");
        var registered = Field<List<(MenuItem Item, string Feature)>>(window, "_formatItems");
        var counts = new Dictionary<string, int>();
        for (var pass = 0; pass < 3; pass++)
        {
            foreach (var target in TargetProfile.All)
            {
                selector.SelectedItem = target;
                Invoke(window, "UpdateFormatMenuAvailability");
                if (pass == 0) counts[target.Name] = registered.Count;
                Equal(counts[target.Name], registered.Count, target.Name + ": keine angesammelten Menüeinträge");
                foreach (var (item, feature) in registered)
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
                    Equal(expected, item.IsEnabled, $"Menü-Matrix {target.Name}: {item.Header}");
                }
                foreach (var (menu, _) in menus)
                {
                    var labels = menu.Items.OfType<MenuItem>().Select(item => item.Header.ToString()).ToArray();
                    if (target == topic)
                        Equal("Klein (11)|Groß (20)|Sehr groß (26)", string.Join("|", labels), "Themen-Größen");
                    else Equal(true, labels.Contains("Eigene Größe …"), target.Name + ": eigene Größe erhalten");
                }
            }
        }

        selector.SelectedItem = topic;
        const string imported = "°RR°°11°_Hallo_°r°\r\n\r\n\"Welt\" °>Linktext|https://knuddels.de/<°";
        Invoke(window, "InsertFormattedKCode", imported);
        Equal(imported, KCodeSerializer.Serialize(editor.Document, topic), "Import: Formatierungen, Leerzeile und Link erhalten");
        foreach (var target in new[] { topic, info })
        {
            selector.SelectedItem = target;
            const string channelCode = "_Besuche #CHANNELNAME_\r\n°RR°#ZweiterChannel°r°";
            Invoke(window, "InsertFormattedKCode", channelCode);
            Equal(channelCode, KCodeSerializer.Serialize(editor.Document, target), target.Name + ": Channelverweise im formatierten Import");
            Invoke(window, "InsertFormattedKCode", "_Maskiert_ \\#CHANNELNAME");
            Equal("_Maskiert_ \\#CHANNELNAME", KCodeSerializer.Serialize(editor.Document, target), target.Name + ": maskierter Verweis bleibt maskiert");
            editor.Document = Document("Links: ");
            editor.Selection.Select(editor.Document.ContentEnd, editor.Document.ContentEnd);
            var channelItem = registered.Single(entry => entry.Feature == "ChannelReferences").Item;
            channelItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            Equal("Links: #CHANNELNAME", KCodeSerializer.Serialize(editor.Document, target), target.Name + ": Channelverweis über Menü");
        }
        var original = KCodeSerializer.Serialize(editor.Document, topic);
        foreach (var target in TargetProfile.All) selector.SelectedItem = target;
        Equal(original, KCodeSerializer.Serialize(editor.Document, topic), "Zielwechsel verändert Quelldokument nicht");

        selector.SelectedItem = topic;
        var rainbowItem = registered.Single(entry => (string)entry.Item.Header == "Regenbogen-Umlauf für Auswahl …").Item;
        CheckRainbow(editor, rainbowItem, topic);
        CheckFormattingCorrections(window, editor, selector);

        var normalSizeMenu = menus.Single(entry => !entry.ReplaceMatching).Item;
        foreach (var (label, size) in new[] { ("Klein (11)", 11), ("Groß (20)", 20), ("Sehr groß (26)", 26) })
        {
            editor.Document = Document("Probe");
            editor.SelectAll();
            var item = normalSizeMenu.Items.OfType<MenuItem>().Single(value => (string)value.Header == label);
            item.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            Equal($"°{size}°Probe°r°", KCodeSerializer.Serialize(editor.Document, topic), label + ": Klick erzeugt exakten KCode");
        }

        var output = Field<TextBox>(window, "_kcodeOutput");
        var hint = Field<TextBlock>(window, "_outputDescription");
        foreach (var target in new[] { topic, info })
        {
            var maximum = target == topic ? 250 : 2000;
            foreach (var length in new[] { maximum - 1, maximum, maximum + 1 })
            {
                output.Text = new string('a', length - 2) + "\r\nb";
                Invoke(window, "UpdateOutputDescription", target);
                Equal(true, hint.Text.Contains($"{length} / {maximum} Zeichen"), target.Name + ": Zähler mit CRLF");
                Equal(length > maximum, hint.Text.Contains("überschritten"), target.Name + ": Grenzwert");
                Equal(length + 1, output.Text.Length, target.Name + ": keine Kürzung");
            }
        }
        Invoke(window, "UpdateOutputDescription", TargetProfile.All.Single(target => target.Name == "Bot-Nachricht"));
        Equal(false, hint.Text.Contains("MyChannel"), "Kein MyChannel-Hinweis in anderen Zielen");

        selector.SelectedItem = topic;
        Invoke(window, "InsertFormattedKCode", "°RR°°20°_Willkommen_°r°\r\n\r\nGrüße aus #CHANNELNAME\r\n\"Besuche\" °>unsere Webseite|https://knuddels.de/<°");
        output.Text = KCodeSerializer.Serialize(editor.Document, topic);
        Invoke(window, "UpdateOutputDescription", topic);
        var preview = Field<RichTextBox>(window, "_preview");
        preview.Document = (FlowDocument)typeof(MainWindow).GetMethod("CloneDocument", BindingFlags.NonPublic | BindingFlags.Static)!
            .Invoke(null, [editor.Document, topic])!;
        typeof(MainWindow).GetMethod("ApplyPreviewFormatting", BindingFlags.NonPublic | BindingFlags.Static)!
            .Invoke(null, [preview.Document, topic]);
        Invoke(window, "ApplyPreviewBackground");
        var content = (FrameworkElement)window.Content;
        window.Content = null;
        var renderRoot = new Border { Background = window.Background, Child = content };
        TextElement.SetFontFamily(renderRoot, window.FontFamily);
        TextElement.SetFontSize(renderRoot, window.FontSize);
        TextElement.SetForeground(renderRoot, window.Foreground);
        renderRoot.Measure(new Size(1080, 800));
        renderRoot.Arrange(new Rect(0, 0, 1080, 800));
        renderRoot.UpdateLayout();
        var bitmap = new RenderTargetBitmap(1080, 800, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(renderRoot);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        if (args.Length == 2)
        {
            var path = Path.GetFullPath(args[1]);
            if (!path.EndsWith(".png", StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("PNG-Ziel erforderlich.");
            using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write);
            encoder.Save(file);
        }
        window.Close();
        Console.WriteLine($"{_checks} Prüfungen erfolgreich: alle Zielprofile, Menü-Matrix, Themen-Größen, Formatierungen, Regenbogen, Links, Import, Vorschau, Umbrüche und Zeichengrenzen.");
    }

    private static void CheckRainbow(RichTextBox editor, MenuItem rainbowItem, TargetProfile target)
    {
        editor.ApplyTemplate();
        editor.Document = Document("Ab Cd");
        editor.SelectAll();
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        Equal("°[230,64,64]°A°r°°[147,230,64]°b°r° °[64,230,230]°C°r°°[147,64,230]°d°r°",
            KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: Farbwechsel pro Buchstabe über zwei Wörter");

        var preview = (FlowDocument)typeof(MainWindow).GetMethod("CloneDocument", BindingFlags.NonPublic | BindingFlags.Static)!
            .Invoke(null, [editor.Document, target])!;
        typeof(MainWindow).GetMethod("ApplyPreviewFormatting", BindingFlags.NonPublic | BindingFlags.Static)!
            .Invoke(null, [preview, target]);
        var previewColors = preview.Blocks.OfType<Paragraph>().Single().Inlines.OfType<Run>()
            .Where(run => run.Text != " ").Select(run => ((SolidColorBrush)run.Foreground).Color);
        Equal("#FFE64040|#FF93E640|#FF40E6E6|#FF9340E6", string.Join("|", previewColors), "Regenbogen: Farben in der Vorschau");

        var untouched = Run("Ab  Cd");
        editor.Document = new FlowDocument(new Paragraph(untouched));
        editor.Selection.Select(untouched.ContentStart.GetPositionAtOffset(2), untouched.ContentStart.GetPositionAtOffset(4));
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        Equal("Ab  Cd", KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: reine Leerzeichenauswahl bleibt erhalten");

        const string link = "°>Linktext|https://knuddels.de/<°";
        const string combined = "A\u0308";
        const string emoji = "👩‍💻";
        var first = new Run("x" + combined)
        {
            Tag = (KCodeSerializer.FormatState.Default with { Color = Colors.Red, ColorCode = "RR", HasColor = true, Size = 20, Bold = true, Italic = true }).ToTag()
        };
        var firstParagraph = new Paragraph(first);
        firstParagraph.Inlines.Add(new LineBreak());
        firstParagraph.Inlines.Add(new Run(link) { Tag = new KCodeSerializer.RawKCode(KCodeSerializer.RawKCodeKind.Link) });
        var last = Run(emoji + "By");
        editor.Document = new FlowDocument(firstParagraph);
        editor.Document.Blocks.Add(new Paragraph(new Span(last)));
        editor.Selection.Select(first.ContentStart.GetPositionAtOffset(1), last.ContentEnd.GetPositionAtOffset(-1));
        var selected = editor.Selection.Text;
        var original = KCodeSerializer.Serialize(editor.Document, target);

        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        var expected = $"°RR°°20°_\"x\"_°r°°[230,64,64]°°20°_\"{combined}\"_°r°{target.LineBreak}{link}{target.LineBreak}"
            + $"°[64,230,64]°{emoji}°r°°[64,64,230]°B°r°y";
        Equal(expected, KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: Teilmarkierung, Unicode, Formate, Umbrüche und Link");
        Equal(selected, editor.Selection.Text, "Regenbogen: Teilmarkierung bleibt erhalten");
        Equal(true, editor.CanUndo, "Regenbogen: im Editor rückgängig verfügbar");
        editor.Undo();
        Equal(original, KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: in einem Schritt rückgängig machen");
        editor.Redo();
        Equal(expected, KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: in einem Schritt wiederherstellen");
        rainbowItem.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        Equal(expected, KCodeSerializer.Serialize(editor.Document, target), "Regenbogen: erneuter Klick verteilt dieselben Farben");
    }

    private static FlowDocument Document(params string[] paragraphs)
    {
        var document = new FlowDocument();
        foreach (var text in paragraphs)
            document.Blocks.Add(new Paragraph(new Run(text) { Tag = KCodeSerializer.FormatState.Default.ToTag() }) { TextAlignment = TextAlignment.Left });
        return document;
    }

    private static Run Run(string text) => new(text) { Tag = KCodeSerializer.FormatState.Default.ToTag() };

    private static T Field<T>(object source, string name) => (T)source.GetType().GetField(name, PrivateInstance)!.GetValue(source)!;
    private static object? Invoke(object source, string method, params object[] arguments) =>
        source.GetType().GetMethod(method, PrivateInstance)!.Invoke(source, arguments);
    private static void Equal<T>(T expected, T actual, string label)
    {
        if (!Equals(expected, actual)) throw new Exception($"{label}: erwartet {expected}, erhalten {actual}");
        _checks++;
    }
}
