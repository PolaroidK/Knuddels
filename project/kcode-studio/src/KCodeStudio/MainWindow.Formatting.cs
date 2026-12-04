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
    private void ApplyColor(Color color, string? semanticColorCode = null)
    {
        ApplyFormat(format => format with { Color = color, ColorCode = semanticColorCode, HasColor = true });
    }

    private void ApplyFontSize(double size)
    {
        ApplyFormat(format => format with { Size = size });
    }

    private void ToggleBold() => ToggleFormat(format => format.Bold, (format, enabled) => format with { Bold = enabled });

    private void ToggleItalic() => ToggleFormat(format => format.Italic, (format, enabled) => format with { Italic = enabled });

    private void ToggleFormat(Func<KCodeSerializer.FormatState, bool> isEnabled,
        Func<KCodeSerializer.FormatState, bool, KCodeSerializer.FormatState> change)
    {
        var selected = GetSelectedRuns().ToList();
        var enable = selected.Any(range => !isEnabled(KCodeSerializer.FormatState.FromRun(range.Run)));
        ApplyRunEdits(selected.Select(range => (range, FormatParts(range, format => change(format, enable)))));
    }

    private void ApplyFormat(Func<KCodeSerializer.FormatState, KCodeSerializer.FormatState> change)
    {
        ApplyRunEdits(GetSelectedRuns().Select(range => (range, FormatParts(range, change))));
    }

    private void ReplaceMatchingFormat(Func<KCodeSerializer.FormatState, KCodeSerializer.FormatState> change)
    {
        var sample = GetSelectedRuns().FirstOrDefault().Run;
        if (sample is null) return;
        var sourceFormat = KCodeSerializer.FormatState.FromRun(sample);
        var replacement = change(sourceFormat);
        if (replacement == sourceFormat) return;

        var selection = _editor.Selection;
        var matching = EnumerateRuns(_editor.Document)
            .Where(run => !KCodeSerializer.TryGetRawKCode(run.Tag, out _) && KCodeSerializer.FormatState.FromRun(run).Equals(sourceFormat))
            .Select(run => (GetRunRange(run, selection), (IEnumerable<RunPart>)[new RunPart(run.Text.Length, replacement.ToTag())]));
        ApplyRunEdits(matching);
    }

    private void ResetColorAndSize()
    {
        ApplyFormat(format => format with { Color = Colors.Black, ColorCode = null, HasColor = false, Size = 16 });
    }

    private void ResetAllFormatting()
    {
        ApplyFormat(_ => KCodeSerializer.FormatState.Default);
    }

    private void ChooseCustomColor(bool replaceMatching = false)
    {
        using var dialog = new Forms.ColorDialog { FullOpen = true };
        if (dialog.ShowDialog() == Forms.DialogResult.OK)
        {
            var color = Color.FromRgb(dialog.Color.R, dialog.Color.G, dialog.Color.B);
            if (replaceMatching) ReplaceMatchingFormat(format => format with { Color = color, ColorCode = null, HasColor = true });
            else ApplyColor(color);
        }
    }

    private void ChooseCustomFontSize(bool replaceMatching = false)
    {
        var maximumSize = (_targetSelector.SelectedItem as TargetProfile)?.MaximumFontSize ?? 300;
        var input = new TextBox { Width = 130, Text = "16", Margin = new Thickness(0, 8, 0, 12) };
        var dialog = new Window
        {
            Title = "Eigene Schriftgröße", Owner = this, WindowStartupLocation = WindowStartupLocation.CenterOwner,
            ResizeMode = ResizeMode.NoResize, SizeToContent = SizeToContent.WidthAndHeight, ShowInTaskbar = false
        };
        var panel = new StackPanel { Margin = new Thickness(18) };
        panel.Children.Add(new TextBlock { Text = $"KCode-Schriftgröße (1 bis {maximumSize}):" });
        panel.Children.Add(input);
        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        var cancel = CreateButton("Abbrechen", (_, _) => dialog.DialogResult = false);
        var accept = CreateButton("Übernehmen", (_, _) => dialog.DialogResult = true, primary: true);
        buttons.Children.Add(cancel);
        buttons.Children.Add(accept);
        panel.Children.Add(buttons);
        dialog.Content = panel;
        dialog.Loaded += (_, _) => { input.Focus(); input.SelectAll(); };

        if (dialog.ShowDialog() != true) return;
        if (int.TryParse(input.Text, NumberStyles.Integer, CultureInfo.CurrentCulture, out var size) && size is >= 1 && size <= maximumSize)
        {
            if (replaceMatching) ReplaceMatchingFormat(format => format with { Size = size });
            else ApplyFontSize(size);
            return;
        }
        System.Windows.MessageBox.Show(this, $"Bitte eine ganze Zahl von 1 bis {maximumSize} eingeben.", "Ungültige Schriftgröße", MessageBoxButton.OK, MessageBoxImage.Warning);
    }

    private void InsertLineBreak()
    {
        _editor.Selection.Text = Environment.NewLine;
        _editor.Focus();
        UpdateViews();
    }

    private void InsertRawKCode(string code, KCodeSerializer.RawKCodeKind kind = KCodeSerializer.RawKCodeKind.Literal)
    {
        var selection = _editor.Selection;
        using (_editor.DeclareChangeBlock())
        {
            selection.Text = string.Empty;
            var run = new KCodeRun(code) { Tag = new KCodeSerializer.RawKCode(kind) };
            var raw = new RawKCodeSpan(run, selection.Start);
            _editor.CaretPosition = raw.ElementEnd;
        }
        _editor.Focus();
    }

    private void ApplyAlignment(TextAlignment alignment)
    {
        var first = _editor.Selection.Start.Paragraph;
        var last = _editor.Selection.End.Paragraph;
        for (var paragraph = first; paragraph is not null; paragraph = paragraph.NextBlock as Paragraph)
        {
            paragraph.TextAlignment = alignment;
            if (paragraph == last) break;
        }
        _editor.Focus();
        UpdateViews();
    }

    private void ApplyRainbow()
    {
        var selected = new List<(RunRange Range, List<(int Offset, int Length)> Characters)>();
        foreach (var range in GetSelectedRuns())
        {
            var characters = new List<(int Offset, int Length)>();
            var enumerator = StringInfo.GetTextElementEnumerator(range.Run.Text);
            while (enumerator.MoveNext())
            {
                var offset = enumerator.ElementIndex;
                if (offset >= range.EndOffset) break;
                var character = enumerator.GetTextElement();
                if (offset >= range.StartOffset && offset + character.Length <= range.EndOffset && !string.IsNullOrWhiteSpace(character))
                    characters.Add((offset, character.Length));
            }

            if (characters.Count > 0)
                selected.Add((range, characters));
        }

        var colorableCount = selected.Sum(edit => edit.Characters.Count);
        if (colorableCount == 0) return;

        var colorIndex = 0;
        ApplyRunEdits(selected.Select(edit => (edit.Range, RainbowParts(edit.Range.Run, edit.Characters))));

        IEnumerable<RunPart> RainbowParts(Run run, List<(int Offset, int Length)> characters)
        {
            var format = KCodeSerializer.FormatState.FromRun(run);
            foreach (var (offset, length) in characters)
            {
                yield return new RunPart(offset, run.Tag);
                var hue = 360d * colorIndex++ / colorableCount;
                var colored = format with { Color = ColorFromHsv(hue, 0.72, 0.9), ColorCode = null, HasColor = true };
                yield return new RunPart(offset + length, colored.ToTag());
            }
            yield return new RunPart(run.Text.Length, run.Tag);
        }
    }

    private readonly record struct RunRange(Run Run, int StartOffset, int EndOffset);
    private readonly record struct RunPart(int EndOffset, object? Tag);

    private IEnumerable<RunRange> GetSelectedRuns()
    {
        var selection = _editor.Selection;
        if (selection.IsEmpty) yield break;
        var start = selection.Start;
        var end = selection.End;
        foreach (var run in EnumerateRuns(_editor.Document))
        {
            if (run.ContentEnd.CompareTo(start) <= 0) continue;
            if (run.ContentStart.CompareTo(end) >= 0) break;
            if (!KCodeSerializer.TryGetRawKCode(run.Tag, out _) && run.Text.Length > 0)
                yield return GetRunRange(run, selection);
        }
    }

    private static RunRange GetRunRange(Run run, TextSelection selection) => new(run,
        run.ContentStart.GetOffsetToPosition(selection.Start), run.ContentStart.GetOffsetToPosition(selection.End));

    private static IEnumerable<RunPart> FormatParts(RunRange range,
        Func<KCodeSerializer.FormatState, KCodeSerializer.FormatState> change)
    {
        var (run, start, end) = range;
        var original = KCodeSerializer.FormatState.FromRun(run);
        var updated = change(original);
        if (updated == original) yield break;
        var length = run.Text.Length;
        yield return new RunPart(Math.Max(start, 0), run.Tag);
        yield return new RunPart(Math.Min(end, length), updated.ToTag());
        yield return new RunPart(length, run.Tag);
    }

    private void ApplyRunEdits(IEnumerable<(RunRange Range, IEnumerable<RunPart> Parts)> edits)
    {
        // Die ursprünglichen Positionen müssen vor dem ersten Eingriff feststehen.
        var changes = edits.Select(edit => (edit.Range, Parts: edit.Parts.ToArray()))
            .Where(edit => edit.Parts.Length > 0).ToList();
        if (changes.Count == 0) return;

        var selection = _editor.Selection;
        var start = selection.Start;
        var end = selection.End;
        using (_editor.DeclareChangeBlock())
        {
            foreach (var ((run, startOffset, endOffset), parts) in changes)
            {
                var text = run.Text;
                var inlines = run.SiblingInlines;
                var offset = 0;

                // TextRange-Eigenschaften verschmelzen benachbarte Runs und können dabei KCode-Tags verlieren.
                foreach (var (partEnd, tag) in parts)
                {
                    if (partEnd == offset) continue;
                    var part = new KCodeRun(text[offset..partEnd])
                    {
                        Tag = tag,
                        FontFamily = run.FontFamily,
                        FontSize = run.FontSize,
                        Foreground = run.Foreground,
                        FontWeight = run.FontWeight,
                        FontStyle = run.FontStyle
                    };
                    inlines.InsertBefore(run, part);
                    if (startOffset >= offset && startOffset < partEnd)
                        start = part.ContentStart.GetPositionAtOffset(startOffset - offset)!;
                    if (endOffset > offset && endOffset <= partEnd)
                        end = part.ContentStart.GetPositionAtOffset(endOffset - offset)!;
                    offset = partEnd;
                }
                inlines.Remove(run);
            }
            selection.Select(start, end);
        }
        _editor.Focus();
    }

    private void NormalizeEditorAppearance()
    {
        if (_normalizingEditor) return;
        _normalizingEditor = true;
        try
        {
            // Do not apply character properties to the entire document here.
            // WPF then coalesces neighbouring Runs and silently retains only
            // the first Run.Tag. Tags hold the KCode formatting state, so an
            // alignment change used to turn e.g. a bold title plus plain body
            // into one bold section.
            NormalizeParagraphLayout(_editor.Document);
        }
        finally { _normalizingEditor = false; }
    }

    private static void NormalizeParagraphLayout(FlowDocument document)
    {
        foreach (var paragraph in document.Blocks.OfType<Paragraph>())
            paragraph.Margin = new Thickness(0);
    }

    private static Color ColorFromHsv(double hue, double saturation, double value)
    {
        var chroma = value * saturation;
        var secondary = chroma * (1 - Math.Abs((hue / 60d % 2) - 1));
        var match = value - chroma;
        var (red, green, blue) = hue switch
        {
            < 60 => (chroma, secondary, 0d), < 120 => (secondary, chroma, 0d),
            < 180 => (0d, chroma, secondary), < 240 => (0d, secondary, chroma),
            < 300 => (secondary, 0d, chroma), _ => (chroma, 0d, secondary)
        };
        return Color.FromRgb((byte)Math.Round((red + match) * 255), (byte)Math.Round((green + match) * 255), (byte)Math.Round((blue + match) * 255));
    }

}
