using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Threading;
using KCodeStudio.Tests;

namespace KCodeStudio.UiTests;

/// <summary>Stufe 3: Formatierungskorrekturen, Bausteine, Links, Ausrichtung und Zielprofile über das Kontextmenü des Editors.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class FormatierungTests
{
    private const string Link = "°>Linktext|https://forum.knuddels.de/<°";
    private const string Nickname = "°>/w Nickname<°";
    private const string TwoCommands = "°>Linktext|/linksklick|/rechtsklick<°";

    private static TargetProfile Bot => KCode.Profil("Bot-Nachricht");

    [Fact(DisplayName = "Fett, Kursiv, Farbe, Zurücksetzen und Ersetzen erhalten Links und übrige Formate")]
    public void FormatierungErhaeltLinksUndFormate() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        foreach (var target in TargetProfile.All.Where(target => target.SupportsTextFormatting))
        {
            ui.Target = target;
            var editor = ui.Editor;
            var renderedLink = target.SupportsLinks ? Link : "Linktext";
            ui.Import($"°R°xA°r°{Link}°B°By°r°");
            var runs = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Run>().ToArray();
            editor.Selection.Select(runs[0].ContentStart.GetPositionAtOffset(1), runs[^1].ContentEnd.GetPositionAtOffset(-1));
            var selected = editor.Selection.Text;
            ui.Click("Fett");
            KCode.Equal($"°R°x°r°°R°_A_°r°{renderedLink}°B°_B_°r°°B°y°r°", ui.Output(), target.Name + ": Teilmarkierung fett, Farben und Link bleiben");
            KCode.Equal(selected, editor.Selection.Text, target.Name + ": Markierung bleibt erhalten");
            editor.Undo();
            KCode.Equal($"°R°xA°r°{renderedLink}°B°By°r°", ui.Output(), target.Name + ": Formatierung in einem Schritt rückgängig");
            editor.Redo();
            KCode.Equal($"°R°x°r°°R°_A_°r°{renderedLink}°B°_B_°r°°B°y°r°", ui.Output(), target.Name + ": Formatierung wiederherstellen");

            ui.Import("_A_\"B\"");
            editor.SelectAll();
            ui.Click("Farbe", "Rot");
            KCode.Equal("°R°_A_°r°°R°\"B\"°r°", ui.Output(), target.Name + ": Farbe erhält Fett und Kursiv");
            ui.Click("Fett");
            KCode.Equal("°R°_A_°r°°R°_\"B\"_°r°", ui.Output(), target.Name + ": Fett in gemischter Auswahl einschalten");
            ui.Click("Fett");
            KCode.Equal("°R°A°r°°R°\"B\"°r°", ui.Output(), target.Name + ": Fett in vollständig fetter Auswahl ausschalten");
            ui.Click("Kursiv");
            KCode.Equal("°R°\"A\"°r°°R°\"B\"°r°", ui.Output(), target.Name + ": Kursiv in gemischter Auswahl einschalten");

            ui.Import("°R°°20°_A_°r°°B°°11°\"B\"°r°");
            editor.SelectAll();
            ui.Click("Farbe und Größe zurücksetzen");
            KCode.Equal("_A_\"B\"", ui.Output(), target.Name + ": Zurücksetzen erhält Fett und Kursiv");

            editor.Document = KCode.Document("Ab Cd");
            editor.SelectAll();
            ui.Click("Farbe", "Regenbogen-Umlauf für Auswahl …");
            ui.Click("Fett");
            KCode.Equal("°[230,64,64]°_A_°r°°[147,230,64]°_b_°r°_ _°[64,230,230]°_C_°r°°[147,64,230]°_d_°r°",
                ui.Output(), target.Name + ": Fett erhält den Regenbogen");

            ui.Import($"°R°A°r°°B°B°r°{Link}°R°C°r°");
            var first = (Run)((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.FirstInline!;
            editor.Selection.Select(first.ContentStart, first.ContentEnd);
            ui.Invoke("UpdateFormatMenuAvailability");
            ui.Click("Gleiche Formatierung im ganzen Text ersetzen", "Farbe", "Grün");
            KCode.Equal($"°G°A°r°°B°B°r°{renderedLink}°G°C°r°", ui.Output(), target.Name + ": Ersetzen ändert nur passende Abschnitte");
            KCode.Equal("A", editor.Selection.Text, target.Name + ": Ersetzen behält Beispielmarkierung");

            if (target.SupportsLinks)
            {
                CheckRawInsertion(ui, Link, "Verlinkung", "Linktext mit URL");
                CheckRawInsertion(ui, Nickname, "Verlinkung", "Nickname (/w)");
            }
            CheckRawInsertion(ui, "\\", "Sonderzeichen maskieren");
        }
    });

    [Fact(DisplayName = "Bot- und UserApp-Bausteine und Links bleiben Roh-KCode")]
    public void BausteineBleibenRohKCode() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        var editor = ui.Editor;
        foreach (var target in new[] { Bot, KCode.Profil("UserApp-Nachricht") })
        {
            ui.Target = target;
            foreach (var (name, code) in Editorfenster.StaticField<IReadOnlyList<(string Name, string Code)>>("ComponentTemplates"))
                CheckComponent(code, "Bot-/UserApp-Bausteine", name);
            foreach (var name in Editorfenster.StaticField<IReadOnlyList<string>>("UnconfirmedComponents"))
                CheckComponent($"°>{name}<°", "Unbestätigt (Community-Wissen)", $"{{{name}}}");
            CheckComponent("°#!°", "Zeilenumbruch mit Punkten");
            CheckComponent("°-°", "Trennlinie");
            CheckComponent(TwoCommands, "Verlinkung", "Link mit zwei Befehlen");

            void CheckComponent(string code, params string[] path)
            {
                ui.Import("°R°A°r°x°B°B°r°");
                var middle = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Run>().ElementAt(1);
                editor.Selection.Select(middle.ContentStart, middle.ContentEnd);
                ui.Click(path);
                KCode.Equal($"°R°A°r°{code}°B°B°r°", ui.Output(), target.Name + ": " + path[^1] + " bleibt Roh-KCode");
            }
        }

        ui.Target = Bot;
        ui.Import("°R°ABCD°r°");
        var colored = (Run)((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.FirstInline!;
        editor.Selection.Select(colored.ContentStart.GetPositionAtOffset(1), colored.ContentStart.GetPositionAtOffset(3));
        ui.Click("Verlinkung", "Linktext mit URL");
        KCode.Equal($"°R°A°r°{Link}°R°D°r°", ui.Output(), "Linkeinfügung erhält Formatierung vor und nach der Markierung");
        editor.Undo();
        KCode.Equal("°R°ABCD°r°", ui.Output(), "Linkeinfügung in einem Schritt rückgängig");
        editor.Redo();
        KCode.Equal($"°R°A°r°{Link}°R°D°r°", ui.Output(), "Linkeinfügung wiederherstellen");

        editor.Document = new FlowDocument();
        ui.Click("Verlinkung", "Linktext mit URL");
        KCode.Equal(Link, ui.Output(), "Link im leeren Dokument");
        editor.Selection.Text = "_";
        KCode.Equal(Link + "\\_", ui.Output(), "Nach Linkeinfügung geschriebener Text ist normaler Text");

        ui.Import(Link);
        var raw = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Span>().Single().Inlines.OfType<Run>().Single();
        editor.Selection.Select(raw.ContentStart.GetPositionAtOffset(2), raw.ContentStart.GetPositionAtOffset(10));
        editor.Selection.Text = "Webseite";
        KCode.Equal("°>Webseite|https://forum.knuddels.de/<°", ui.Output(), "Linktext eines importierten Links bleibt bearbeitbar");

        ui.Import($"°R°Ax°r°{Bot.LineBreak}°B°yB°r°");
        var paragraphs = editor.Document.Blocks.OfType<Paragraph>().ToArray();
        var left = (Run)paragraphs[0].Inlines.FirstInline!;
        var right = (Run)paragraphs[1].Inlines.FirstInline!;
        editor.Selection.Select(left.ContentStart.GetPositionAtOffset(1), right.ContentStart.GetPositionAtOffset(1));
        ui.Click("Verlinkung", "Linktext mit URL");
        KCode.Equal($"°R°A°r°{Link}°B°B°r°", ui.Output(), "Linkeinfügung über eine Absatzgrenze erhält umliegende Farben");
    });

    [Fact(DisplayName = "Ausrichtung und eingefügte Formatierung bleiben beim erneuten Import erhalten")]
    public void AusrichtungUndEinfuegenBleibenErhalten() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        foreach (var target in TargetProfile.All.Where(target => target.SupportsAlignment))
        {
            ui.Target = target;
            foreach (var alignment in new[] { "CENTER", "RIGHT", "JUSTIFY" })
            {
                foreach (var code in new[]
                {
                    $"°>{alignment}<°Text°>LEFT<°",
                    $"°>{alignment}<°Text{target.LineBreak}°>LEFT<°Rest",
                    $"°>{alignment}<°Text{target.LineBreak}°>LEFT<°"
                })
                {
                    ui.Import(code);
                    KCode.Equal(code, ui.Output(), $"{target.Name}: {alignment} beim erneuten Import erhalten");
                }
            }
        }

        ui.Target = Bot;
        foreach (var code in new[] { "_Fett_", "\"Kursiv\"", "_\"Beides\"_", "_Fett_ und normal", "_Eins__Zwei_" })
        {
            ui.Editor.Document = KCode.Document("Vorher");
            // Synthetische Einfügedaten statt der persönlichen Zwischenablage.
            var args = new DataObjectPastingEventArgs(new DataObject(DataFormats.UnicodeText, code), false, DataFormats.UnicodeText);
            ui.Invoke("OnEditorPasting", ui.Editor, args);
            ui.Editor.Dispatcher.Invoke(() => { }, DispatcherPriority.Background);
            KCode.Equal(true, args.CommandCancelled, $"Einfügen erkennt KCode {code}");
            KCode.Equal(code, ui.Output(), $"Einfügen übernimmt Formatierung {code}");
        }
    });

    [Fact(DisplayName = "Zielwechsel filtert importierte Bausteine und Rückwechsel stellt sie wieder her")]
    public void ZielwechselFiltertBausteine() => WpfThread.Run(() =>
    {
        using var ui = new Editorfenster();
        const string image = "°>bild.gif<°";
        const string hover = "°>https://cdn.example.org/bild.PNG?x=1|hover.gif<°";
        const string compactLink = "°BB>Farbe|/befehl<°";
        const string commandFirst = "°>/start|Start<°";
        var source = $"°42°A°r°{image}{hover}{TwoCommands}{Link}{Nickname}{compactLink}{commandFirst}B";
        ui.Target = Bot;
        ui.Import(source);
        foreach (var target in TargetProfile.All)
        {
            ui.Target = target;
            var size = target.Name == "Profil / Wildspace" ? 30 : 42;
            var first = target.SupportsTextFormatting ? $"°{size}°A°r°" : "A";
            var components = target.SupportsComponents ? $"{image}{hover}{TwoCommands}" : "";
            var links = target.SupportsLinks ? $"{Link}{Nickname}{compactLink}{commandFirst}" : "LinktextNicknameFarbeStart";
            KCode.Equal(first + components + links + "B", ui.Output(), target.Name + ": Zielwechsel filtert importierte Bausteine");

            var paragraph = (Paragraph)ui.Preview(target).Blocks.FirstBlock!;
            KCode.Equal(target.SupportsTextFormatting ? (double)size : 16d, paragraph.Inlines.FirstInline!.FontSize,
                target.Name + ": Schriftgröße der Vorschau folgt dem Profil");
            if (target.Name == "Webseite / Forum")
                KCode.Equal("ALinktextNicknameFarbeStartB", new TextRange(paragraph.ContentStart, paragraph.ContentEnd).Text,
                    "Klartextvorschau lässt Bausteine aus und zeigt Linktexte");
        }
        ui.Target = Bot;
        KCode.Equal(source, ui.Output(), "Rückwechsel erhält den importierten Original-KCode");
    });

    private static void CheckRawInsertion(Editorfenster ui, string code, params string[] path)
    {
        foreach (var (text, start, end, expected) in new[]
        {
            ("", 0, 0, code), ("AB", 1, 1, $"A{code}B"), ("AxB", 1, 2, $"A{code}B"),
            ("AB", 0, 0, $"{code}AB"), ("AB", 2, 2, $"AB{code}")
        })
        {
            var run = KCode.Run(text);
            ui.Editor.Document = new FlowDocument(new Paragraph(run));
            ui.Editor.Selection.Select(run.ContentStart.GetPositionAtOffset(start), run.ContentStart.GetPositionAtOffset(end));
            ui.Click(path);
            KCode.Equal(expected, ui.Output(), $"{ui.Target.Name}: {path[^1]} bleibt Roh-KCode an Position {start} bis {end}");
        }
    }
}
