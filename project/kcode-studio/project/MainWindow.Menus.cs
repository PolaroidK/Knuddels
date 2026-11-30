using System.IO;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Threading;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Forms = System.Windows.Forms;
using Button = System.Windows.Controls.Button;
using Brushes = System.Windows.Media.Brushes;
using CheckBox = System.Windows.Controls.CheckBox;
using Clipboard = System.Windows.Clipboard;
using Color = System.Windows.Media.Color;
using ComboBox = System.Windows.Controls.ComboBox;
using ContextMenu = System.Windows.Controls.ContextMenu;
using DataObject = System.Windows.DataObject;
using FontFamily = System.Windows.Media.FontFamily;
using HorizontalAlignment = System.Windows.HorizontalAlignment;
using MenuItem = System.Windows.Controls.MenuItem;
using Orientation = System.Windows.Controls.Orientation;
using RichTextBox = System.Windows.Controls.RichTextBox;
using SaveFileDialog = Microsoft.Win32.SaveFileDialog;
using Size = System.Windows.Size;
using TextBox = System.Windows.Controls.TextBox;

namespace KCodeStudio;

public sealed partial class MainWindow
{
    private static readonly IReadOnlyDictionary<string, Color> Palette = new Dictionary<string, Color>
    {
        ["Grau"] = Color.FromRgb(128, 128, 128), ["Blau"] = Colors.Blue, ["Cyan"] = Colors.Cyan,
        ["Dunkelgrau"] = Color.FromRgb(64, 64, 64), ["Dunkelgrün"] = Color.FromRgb(0, 172, 0),
        ["Grün"] = Colors.Lime, ["Schwarz"] = Colors.Black, ["Hellgrau"] = Color.FromRgb(192, 192, 192),
        ["Magenta"] = Colors.Magenta, ["Braun"] = Color.FromRgb(150, 74, 0), ["Orange"] = Color.FromRgb(255, 200, 0),
        ["Pink"] = Color.FromRgb(255, 175, 175), ["Rot"] = Colors.Red, ["Weiß"] = Colors.White, ["Gelb"] = Colors.Yellow
    };

    private static readonly IReadOnlyList<(string Name, string Code)> ComponentTemplates =
    [
        ("Befehl-Link", "°>Linktext|/befehl<°"),
        ("Link in Channel-Blau", "°BB>Linktext|https://forum.knuddels.de/<°"),
        ("Bild-Link mit Icon", "°>icon.png<>--<>Text|/befehl<°"),
        ("Bild", "°>bild.gif<°"),
        ("Bild mit Mouseover", "°>bild.gif|hover.gif<°"),
        ("Bild mit Link", "°>bild.gif|hover.gif<>|/befehl<°"),
        ("Bild mit Links-/Rechtsklick", "°>bild.gif|hover.gif<>--<>|/links|/rechts<°"),
        ("Bild mit Größe (100 × 100)", "°>bild...w_100.h_100.gif<°"),
        ("Bild mit Beschriftung", "°>bild...label_Text.labelcolor_255,255,255.gif<°"),
        ("Button mit Befehl", "°>{button}Text|ID|call|/befehl<°"),
        ("Button mit Farbe & Größe", "°>{button}Text|ID|color|120,230,90~60,170,25|width|200|height|32<°"),
        ("Schriftart (Arial, 14)", "°>{font}Arial<14°"),
        ("Countdown (2 Minuten)", "°>{countdown}time=120000|format=DE|timeUpText=Zeit abgelaufen<°"),
        ("Tabelle (2 × 2)", "°>{table||w1|w1}<°°>{tc}<°A°>{tc}<°B°>{tr}<°°>{tc}<°C°>{tc}<°D°>{endtable}<°"),
        ("Tooltip-Definition", "°>{definetext|1}<°Tooltip-Inhalt°>{definetext|1}<°"),
        ("Tooltip-Auslöser (Hover)", "°>Text|/void{{onEnter=/openpulldown id_1.w_100.h_100}}{{onExit=/closepulldown id_1}}<°"),
        ("Tooltip-Auslöser (Klick)", "°>Text|/doubleaction /befehl|/openpulldown id_1.w_100.h_100<°"),
        ("Tabgruppe (ab 1)", "°>{addDisplayGroup}1<°°>{displayGroup}1<°Inhalt°>{displayGroupEnd}<°"),
        ("Tab-Navigation", "°>Tab 1|/tp-showgrp 1<°°>{setdisplaygroup}1<°"),
        ("Sprite (Beispiel)", "°>{sprite}type:0|maxspeed:100|w:15|h:16<°"),
        ("Privates Hintergrundbild", "°>{bgimage}bild.png|0<°")
    ];

    private static readonly IReadOnlyList<string> UnconfirmedComponents =
    [
        "textfield", "slider", "checkbox", "choice", "globalopacity", "overlaypositioning", "imageboxbackground",
        "colorboxstart", "colorboxend", "imageboxstart", "imageboxend", "bgimagebox", "bgimageboxoff",
        "switchtab", "showtab", "noxrep", "drag", "dragging", "scroll", "scrolling", "textborder", "textbordersize",
        "linkhovercolor", "linkhovercolorreset", "wordbreak", "autolinecut", "+superscript", "-superscript",
        "padding", "paddingleft", "paddingright", "aligntop", "mdist", "mdist!", "mdistend", "pp", "pponly",
        "noppcount", "snap", "signaturestart", "signatureend"
    ];

    private ContextMenu CreateFormatMenu()
    {
        var menu = new ContextMenu();
        menu.Opened += (_, _) => UpdateFormatMenuAvailability();

        var colors = new MenuItem { Header = "Farbe" };
        foreach (var (name, color) in Palette)
            colors.Items.Add(CreateFormatMenuItem(name, "NamedColors", (_, _) => ApplyColor(color)));
        colors.Items.Add(new Separator());
        colors.Items.Add(CreateFormatMenuItem("Eigene RGB-Farbe …", "RgbColors", (_, _) => ChooseCustomColor()));
        colors.Items.Add(CreateFormatMenuItem("Regenbogen-Umlauf für Auswahl …", "RgbColors", (_, _) => ApplyRainbow()));
        colors.Items.Add(new Separator());
        colors.Items.Add(CreateFormatMenuItem("Channel-Blau (°BB°)", "ChannelColors", (_, _) => ApplyColor(Colors.Blue, "BB")));
        colors.Items.Add(CreateFormatMenuItem("Channel-Rot (°RR°)", "ChannelColors", (_, _) => ApplyColor(Colors.Red, "RR")));
        menu.Items.Add(colors);

        menu.Items.Add(CreateFontSizeMenu());
        menu.Items.Add(new Separator());
        menu.Items.Add(CreateFormatMenuItem("Fett", "Bold", (_, _) => ToggleBold()));
        menu.Items.Add(CreateFormatMenuItem("Kursiv", "Italic", (_, _) => ToggleItalic()));
        menu.Items.Add(CreateReplaceMatchingFormatMenu());

        var alignment = new MenuItem { Header = "Ausrichtung" };
        alignment.Items.Add(CreateFormatMenuItem("Linksbündig", "Alignment", (_, _) => ApplyAlignment(TextAlignment.Left)));
        alignment.Items.Add(CreateFormatMenuItem("Zentriert", "Alignment", (_, _) => ApplyAlignment(TextAlignment.Center)));
        alignment.Items.Add(CreateFormatMenuItem("Rechtsbündig", "Alignment", (_, _) => ApplyAlignment(TextAlignment.Right)));
        alignment.Items.Add(CreateFormatMenuItem("Blocksatz", "Alignment", (_, _) => ApplyAlignment(TextAlignment.Justify)));
        menu.Items.Add(alignment);

        menu.Items.Add(new Separator());
        menu.Items.Add(CreateFormatMenuItem("Neue Zeile", "LineBreak", (_, _) => InsertLineBreak()));
        menu.Items.Add(CreateFormatMenuItem("Zeilenumbruch mit Punkten", "Components", (_, _) => InsertRawKCode("°#!°", KCodeSerializer.RawKCodeKind.DottedLineBreak)));
        menu.Items.Add(CreateFormatMenuItem("Trennlinie", "Components", (_, _) => InsertRawKCode("°-°", KCodeSerializer.RawKCodeKind.Component)));
        menu.Items.Add(CreateFormatMenuItem("Farbe und Größe zurücksetzen", "Reset", (_, _) => ResetColorAndSize()));
        menu.Items.Add(CreateFormatMenuItem("Alle Formatierungen zurücksetzen", "SectionReset", (_, _) => ResetAllFormatting()));
        menu.Items.Add(CreateFormatMenuItem("Sonderzeichen maskieren", "Escape", (_, _) => InsertRawKCode("\\")));

        var links = new MenuItem { Header = "Verlinkung" };
        links.Items.Add(CreateFormatMenuItem("Linktext mit URL", "Links", (_, _) => InsertRawKCode("°>Linktext|https://forum.knuddels.de/<°", KCodeSerializer.RawKCodeKind.Link)));
        links.Items.Add(CreateFormatMenuItem("Channel verlinken (#CHANNELNAME)", "ChannelReferences", (_, _) =>
        {
            _editor.Selection.Text = "#CHANNELNAME";
            _editor.Focus();
            UpdateViews();
        }));
        links.Items.Add(CreateFormatMenuItem("Link mit zwei Befehlen", "Components", (_, _) => InsertRawKCode("°>Linktext|/linksklick|/rechtsklick<°", KCodeSerializer.RawKCodeKind.Component)));
        links.Items.Add(CreateFormatMenuItem("Nickname (/w)", "Links", (_, _) => InsertRawKCode("°>/w Nickname<°", KCodeSerializer.RawKCodeKind.Link)));
        menu.Items.Add(links);

        var components = new MenuItem { Header = "Bot-/UserApp-Bausteine" };
        foreach (var (name, code) in ComponentTemplates)
            components.Items.Add(CreateFormatMenuItem(name, "Components", (_, _) => InsertRawKCode(code, KCodeSerializer.RawKCodeKind.Component)));
        menu.Items.Add(components);

        var unconfirmed = new MenuItem { Header = "Unbestätigt (Community-Wissen)", ToolTip = "Nur erkannt, nicht als unterstützte Syntax behauptet." };
        foreach (var name in UnconfirmedComponents)
            unconfirmed.Items.Add(CreateFormatMenuItem($"{{{name}}}", "Components", (_, _) => InsertRawKCode($"°>{name}<°", KCodeSerializer.RawKCodeKind.Component)));
        menu.Items.Add(unconfirmed);
        return menu;
    }

    private MenuItem CreateReplaceMatchingFormatMenu()
    {
        var replace = new MenuItem
        {
            Header = "Gleiche Formatierung im ganzen Text ersetzen",
            ToolTip = "Eine formatierte Beispielstelle markieren und die neue Formatierung wählen."
        };
        _replaceMatchingFormatMenu = replace;

        var colors = new MenuItem { Header = "Farbe" };
        foreach (var (name, color) in Palette)
            colors.Items.Add(CreateFormatMenuItem(name, "NamedColors", (_, _) => ReplaceMatchingFormat(format => format with { Color = color, ColorCode = null, HasColor = true })));
        colors.Items.Add(new Separator());
        colors.Items.Add(CreateFormatMenuItem("Eigene RGB-Farbe …", "RgbColors", (_, _) => ChooseCustomColor(replaceMatching: true)));
        colors.Items.Add(new Separator());
        colors.Items.Add(CreateFormatMenuItem("Channel-Blau (°BB°)", "ChannelColors", (_, _) => ReplaceMatchingFormat(format => format with { Color = Colors.Blue, ColorCode = "BB", HasColor = true })));
        colors.Items.Add(CreateFormatMenuItem("Channel-Rot (°RR°)", "ChannelColors", (_, _) => ReplaceMatchingFormat(format => format with { Color = Colors.Red, ColorCode = "RR", HasColor = true })));
        replace.Items.Add(colors);

        replace.Items.Add(CreateFontSizeMenu(replaceMatching: true));

        replace.Items.Add(new Separator());
        replace.Items.Add(CreateFormatMenuItem("Fett umschalten", "Bold", (_, _) => ReplaceMatchingFormat(format => format with { Bold = !format.Bold })));
        replace.Items.Add(CreateFormatMenuItem("Kursiv umschalten", "Italic", (_, _) => ReplaceMatchingFormat(format => format with { Italic = !format.Italic })));
        replace.Items.Add(new Separator());
        replace.Items.Add(CreateFormatMenuItem("Farbe und Größe zurücksetzen", "Reset", (_, _) => ReplaceMatchingFormat(format => format with { Color = Colors.Black, ColorCode = null, HasColor = false, Size = 16 })));
        replace.Items.Add(CreateFormatMenuItem("Alle Formatierungen zurücksetzen", "SectionReset", (_, _) => ReplaceMatchingFormat(_ => KCodeSerializer.FormatState.Default)));
        return replace;
    }

    private MenuItem CreateFontSizeMenu(bool replaceMatching = false)
    {
        var menu = new MenuItem { Header = "Schriftgröße" };
        _fontSizeMenus.Add((menu, replaceMatching));
        return menu;
    }

    private void UpdateFontSizeMenus(TargetProfile target)
    {
        if (_fontSizeTarget == target) return;
        _fontSizeTarget = target;
        foreach (var (menu, replaceMatching) in _fontSizeMenus)
        {
            _formatItems.RemoveAll(entry => menu.Items.Contains(entry.Item));
            menu.Items.Clear();
            var presets = target.FontSizePresets ?? new[] { 10, 12, 14, 16, 18, 20, 24, 28 }
                .Select(value => new FontSizePreset(value.ToString(CultureInfo.InvariantCulture), value)).ToArray();
            foreach (var preset in presets)
            {
                var label = target.FontSizePresets is null ? preset.Name : $"{preset.Name} ({preset.Size})";
                menu.Items.Add(CreateFormatMenuItem(label, "Size", (_, _) =>
                {
                    if (replaceMatching) ReplaceMatchingFormat(format => format with { Size = preset.Size });
                    else ApplyFontSize(preset.Size);
                }));
            }
            if (target.FontSizePresets is null)
            {
                menu.Items.Add(new Separator());
                menu.Items.Add(CreateFormatMenuItem("Eigene Größe …", "Size", (_, _) => ChooseCustomFontSize(replaceMatching)));
            }
        }
    }

    private MenuItem CreateFormatMenuItem(string text, string feature, RoutedEventHandler handler)
    {
        var item = new MenuItem { Header = text };
        item.Click += handler;
        _formatItems.Add((item, feature));
        return item;
    }

    private void UpdateFormatMenuAvailability()
    {
        if (_targetSelector.SelectedItem is not TargetProfile target) return;
        UpdateFontSizeMenus(target);
        var supportsTextFormatting = target.SupportsTextFormatting;
        foreach (var (item, feature) in _formatItems)
        {
            item.IsEnabled = feature switch
            {
                "NamedColors" or "RgbColors" or "Size" or "Bold" or "Italic" or "Reset" or "SectionReset" or "Escape" => supportsTextFormatting,
                "ChannelColors" => supportsTextFormatting && target.SupportsChannelColors,
                "Alignment" => target.SupportsAlignment,
                // A paragraph break is also valid in plain-text targets such
                // as Webseite / Forum; it is not a KCode text formatting.
                "LineBreak" => true,
                "Links" => supportsTextFormatting && target.SupportsLinks,
                "ChannelReferences" => target.SupportsChannelReferences,
                "Components" => target.SupportsComponents,
                _ => true
            };
        }
        if (_replaceMatchingFormatMenu is not null)
            _replaceMatchingFormatMenu.IsEnabled = supportsTextFormatting && !_editor.Selection.IsEmpty;
    }

}
