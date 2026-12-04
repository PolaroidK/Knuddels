using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Threading;
using KCodeStudio;

internal static partial class Program
{
    private static void CheckFormattingCorrections(MainWindow window, RichTextBox editor, ComboBox selector)
    {
        var previousTarget = (TargetProfile)selector.SelectedItem;
        var bot = TargetProfile.All.Single(target => target.Name == "Bot-Nachricht");
        var userApp = TargetProfile.All.Single(target => target.Name == "UserApp-Nachricht");
        var wildspace = TargetProfile.All.Single(target => target.Name == "Profil / Wildspace");
        var plain = TargetProfile.All.Single(target => target.Name == "Webseite / Forum");
        const string link = "°>Linktext|https://forum.knuddels.de/<°";
        const string nickname = "°>/w Nickname<°";
        const string twoCommands = "°>Linktext|/linksklick|/rechtsklick<°";

        string Output() => KCodeSerializer.Serialize(editor.Document, (TargetProfile)selector.SelectedItem);
        void Import(string kcode) => Invoke(window, "InsertFormattedKCode", kcode);
        void Click(params string[] path)
        {
            ItemsControl item = editor.ContextMenu;
            foreach (var label in path)
                item = item.Items.OfType<MenuItem>().Single(child => (string)child.Header == label);
            var menu = (MenuItem)item;
            Equal(true, menu.IsEnabled, $"{selector.Text}: {path[^1]} verfügbar");
            menu.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        }

        CheckCombinedFormattingAndLinkMenu();
        CheckComponentMenuAndInsertion();
        CheckFormattingImport();
        CheckTargetProfiles();
        selector.SelectedItem = previousTarget;

        void CheckCombinedFormattingAndLinkMenu()
        {
            foreach (var target in TargetProfile.All.Where(target => target.SupportsTextFormatting))
            {
                selector.SelectedItem = target;
                var renderedLink = target.SupportsLinks ? link : "Linktext";
                Import($"°R°xA°r°{link}°B°By°r°");
                var runs = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Run>().ToArray();
                editor.Selection.Select(runs[0].ContentStart.GetPositionAtOffset(1), runs[^1].ContentEnd.GetPositionAtOffset(-1));
                var selected = editor.Selection.Text;
                Click("Fett");
                Equal($"°R°x°r°°R°_A_°r°{renderedLink}°B°_B_°r°°B°y°r°", Output(),
                    target.Name + ": Teilmarkierung fett, Farben und Link bleiben");
                Equal(selected, editor.Selection.Text, target.Name + ": Markierung bleibt erhalten");
                editor.Undo();
                Equal($"°R°xA°r°{renderedLink}°B°By°r°", Output(), target.Name + ": Formatierung in einem Schritt rückgängig");
                editor.Redo();
                Equal($"°R°x°r°°R°_A_°r°{renderedLink}°B°_B_°r°°B°y°r°", Output(), target.Name + ": Formatierung wiederherstellen");

                Import("_A_\"B\"");
                editor.SelectAll();
                Click("Farbe", "Rot");
                Equal("°R°_A_°r°°R°\"B\"°r°", Output(), target.Name + ": Farbe erhält Fett und Kursiv");
                Click("Fett");
                Equal("°R°_A_°r°°R°_\"B\"_°r°", Output(), target.Name + ": Fett in gemischter Auswahl einschalten");
                Click("Fett");
                Equal("°R°A°r°°R°\"B\"°r°", Output(), target.Name + ": Fett in vollständig fetter Auswahl ausschalten");
                Click("Kursiv");
                Equal("°R°\"A\"°r°°R°\"B\"°r°", Output(), target.Name + ": Kursiv in gemischter Auswahl einschalten");

                Import("°R°°20°_A_°r°°B°°11°\"B\"°r°");
                editor.SelectAll();
                Click("Farbe und Größe zurücksetzen");
                Equal("_A_\"B\"", Output(), target.Name + ": Zurücksetzen erhält Fett und Kursiv");

                editor.Document = Document("Ab Cd");
                editor.SelectAll();
                Click("Farbe", "Regenbogen-Umlauf für Auswahl …");
                Click("Fett");
                Equal("°[230,64,64]°_A_°r°°[147,230,64]°_b_°r°_ _°[64,230,230]°_C_°r°°[147,64,230]°_d_°r°",
                    Output(), target.Name + ": Fett erhält den Regenbogen");

                Import($"°R°A°r°°B°B°r°{link}°R°C°r°");
                var first = (Run)((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.FirstInline!;
                editor.Selection.Select(first.ContentStart, first.ContentEnd);
                Invoke(window, "UpdateFormatMenuAvailability");
                Click("Gleiche Formatierung im ganzen Text ersetzen", "Farbe", "Grün");
                Equal($"°G°A°r°°B°B°r°{renderedLink}°G°C°r°", Output(), target.Name + ": Ersetzen ändert nur passende Abschnitte");
                Equal("A", editor.Selection.Text, target.Name + ": Ersetzen behält Beispielmarkierung");

                if (target.SupportsLinks)
                {
                    CheckRawInsertion(link, "Verlinkung", "Linktext mit URL");
                    CheckRawInsertion(nickname, "Verlinkung", "Nickname (/w)");
                }
                CheckRawInsertion("\\", "Sonderzeichen maskieren");

                void CheckRawInsertion(string code, params string[] path)
                {
                    foreach (var (text, start, end, expected) in new[]
                    {
                        ("", 0, 0, code), ("AB", 1, 1, $"A{code}B"), ("AxB", 1, 2, $"A{code}B"),
                        ("AB", 0, 0, $"{code}AB"), ("AB", 2, 2, $"AB{code}")
                    })
                    {
                        var run = Run(text);
                        editor.Document = new FlowDocument(new Paragraph(run));
                        editor.Selection.Select(run.ContentStart.GetPositionAtOffset(start), run.ContentStart.GetPositionAtOffset(end));
                        Click(path);
                        Equal(expected, Output(), $"{target.Name}: {path[^1]} bleibt Roh-KCode an Position {start} bis {end}");
                    }
                }
            }
        }

        void CheckComponentMenuAndInsertion()
        {
            foreach (var target in new[] { bot, userApp })
            {
                selector.SelectedItem = target;
                var templates = (IReadOnlyList<(string Name, string Code)>)typeof(MainWindow)
                    .GetField("ComponentTemplates", BindingFlags.Static | BindingFlags.NonPublic)!.GetValue(null)!;
                foreach (var (name, code) in templates)
                    CheckComponent(code, "Bot-/UserApp-Bausteine", name);
                var names = (IReadOnlyList<string>)typeof(MainWindow)
                    .GetField("UnconfirmedComponents", BindingFlags.Static | BindingFlags.NonPublic)!.GetValue(null)!;
                foreach (var name in names)
                    CheckComponent($"°>{name}<°", "Unbestätigt (Community-Wissen)", $"{{{name}}}");
                CheckComponent("°#!°", "Zeilenumbruch mit Punkten");
                CheckComponent("°-°", "Trennlinie");
                CheckComponent(twoCommands, "Verlinkung", "Link mit zwei Befehlen");

                void CheckComponent(string code, params string[] path)
                {
                    Import("°R°A°r°x°B°B°r°");
                    var middle = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Run>().ElementAt(1);
                    editor.Selection.Select(middle.ContentStart, middle.ContentEnd);
                    Click(path);
                    Equal($"°R°A°r°{code}°B°B°r°", Output(), target.Name + ": " + path[^1] + " bleibt Roh-KCode");
                }
            }

            selector.SelectedItem = bot;
            Import("°R°ABCD°r°");
            var colored = (Run)((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.FirstInline!;
            editor.Selection.Select(colored.ContentStart.GetPositionAtOffset(1), colored.ContentStart.GetPositionAtOffset(3));
            Click("Verlinkung", "Linktext mit URL");
            Equal($"°R°A°r°{link}°R°D°r°", Output(), "Linkeinfügung erhält Formatierung vor und nach der Markierung");
            editor.Undo();
            Equal("°R°ABCD°r°", Output(), "Linkeinfügung in einem Schritt rückgängig");
            editor.Redo();
            Equal($"°R°A°r°{link}°R°D°r°", Output(), "Linkeinfügung wiederherstellen");

            editor.Document = new FlowDocument();
            Click("Verlinkung", "Linktext mit URL");
            Equal(link, Output(), "Link im leeren Dokument");
            editor.Selection.Text = "_";
            Equal(link + "\\_", Output(), "Nach Linkeinfügung geschriebener Text ist normaler Text");

            Import(link);
            var raw = ((Paragraph)editor.Document.Blocks.FirstBlock!).Inlines.OfType<Span>().Single().Inlines.OfType<Run>().Single();
            editor.Selection.Select(raw.ContentStart.GetPositionAtOffset(2), raw.ContentStart.GetPositionAtOffset(10));
            editor.Selection.Text = "Webseite";
            Equal("°>Webseite|https://forum.knuddels.de/<°", Output(), "Linktext eines importierten Links bleibt bearbeitbar");

            Import($"°R°Ax°r°{bot.LineBreak}°B°yB°r°");
            var paragraphs = editor.Document.Blocks.OfType<Paragraph>().ToArray();
            var left = (Run)paragraphs[0].Inlines.FirstInline!;
            var right = (Run)paragraphs[1].Inlines.FirstInline!;
            editor.Selection.Select(left.ContentStart.GetPositionAtOffset(1), right.ContentStart.GetPositionAtOffset(1));
            Click("Verlinkung", "Linktext mit URL");
            Equal($"°R°A°r°{link}°B°B°r°", Output(), "Linkeinfügung über eine Absatzgrenze erhält umliegende Farben");
        }

        void CheckFormattingImport()
        {
            foreach (var target in TargetProfile.All.Where(target => target.SupportsAlignment))
            {
                selector.SelectedItem = target;
                foreach (var alignment in new[] { "CENTER", "RIGHT", "JUSTIFY" })
                {
                    var oneLine = $"°>{alignment}<°Text°>LEFT<°";
                    var twoLines = $"°>{alignment}<°Text{target.LineBreak}°>LEFT<°Rest";
                    foreach (var code in new[] { oneLine, twoLines, $"°>{alignment}<°Text{target.LineBreak}°>LEFT<°" })
                    {
                        Import(code);
                        Equal(code, Output(), $"{target.Name}: {alignment} beim erneuten Import erhalten");
                    }
                }
            }

            selector.SelectedItem = bot;
            foreach (var code in new[] { "_Fett_", "\"Kursiv\"", "_\"Beides\"_", "_Fett_ und normal", "_Eins__Zwei_" })
            {
                editor.Document = Document("Vorher");
                var data = new DataObject(DataFormats.UnicodeText, code);
                var args = new DataObjectPastingEventArgs(data, false, DataFormats.UnicodeText);
                Invoke(window, "OnEditorPasting", editor, args);
                editor.Dispatcher.Invoke(() => { }, DispatcherPriority.Background);
                Equal(true, args.CommandCancelled, $"Einfügen erkennt KCode {code}");
                Equal(code, Output(), $"Einfügen übernimmt Formatierung {code}");
            }
            foreach (var text in new[] { "Hallo Welt", "Datei_name_test", "__init__", "_offen", "\"offen", "\" \"", "\\_Text\\_", "\\\"Text\\\"" })
                Equal(false, KCodeSerializer.ContainsFormattedKCode(text), $"Keine Formaterkennung für {text}");
        }

        void CheckTargetProfiles()
        {
            const string image = "°>bild.gif<°";
            const string hover = "°>https://cdn.example.org/bild.PNG?x=1|hover.gif<°";
            const string compactLink = "°BB>Farbe|/befehl<°";
            const string commandFirst = "°>/start|Start<°";
            var source = $"°42°A°r°{image}{hover}{twoCommands}{link}{nickname}{compactLink}{commandFirst}B";
            Import(source);
            foreach (var target in TargetProfile.All)
            {
                selector.SelectedItem = target;
                var size = target == wildspace ? 30 : 42;
                var first = target.SupportsTextFormatting ? $"°{size}°A°r°" : "A";
                var components = target.SupportsComponents ? $"{image}{hover}{twoCommands}" : "";
                var links = target.SupportsLinks ? $"{link}{nickname}{compactLink}{commandFirst}" : "LinktextNicknameFarbeStart";
                Equal(first + components + links + "B", Output(), target.Name + ": Zielwechsel filtert importierte Bausteine");

                var preview = (FlowDocument)typeof(MainWindow).GetMethod("CloneDocument", BindingFlags.Static | BindingFlags.NonPublic)!
                    .Invoke(null, [editor.Document, target])!;
                typeof(MainWindow).GetMethod("ApplyPreviewFormatting", BindingFlags.Static | BindingFlags.NonPublic)!
                    .Invoke(null, [preview, target]);
                var paragraph = (Paragraph)preview.Blocks.FirstBlock!;
                Equal(target.SupportsTextFormatting ? (double)size : 16d, paragraph.Inlines.FirstInline!.FontSize,
                    target.Name + ": Schriftgröße der Vorschau folgt dem Profil");
                if (target == plain)
                    Equal("ALinktextNicknameFarbeStartB", new TextRange(paragraph.ContentStart, paragraph.ContentEnd).Text,
                        "Klartextvorschau lässt Bausteine aus und zeigt Linktexte");
            }
            selector.SelectedItem = bot;
            Equal(source, Output(), "Rückwechsel erhält den importierten Original-KCode");
        }
    }
}
