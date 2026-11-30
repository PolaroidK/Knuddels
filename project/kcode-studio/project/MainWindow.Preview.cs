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
    private void UpdateViews()
    {
        if (_updating || !IsLoaded) return;
        _updating = true;
        try
        {
            var previewScrollOffset = GetScrollViewer(_preview)?.VerticalOffset;
            var target = (TargetProfile)_targetSelector.SelectedItem;
            _kcodeOutput.Text = KCodeSerializer.Serialize(_editor.Document, target);
            UpdateOutputDescription(target);
            _preview.Document = CloneDocument(_editor.Document, target);
            ApplyPreviewFormatting(_preview.Document, target);
            ApplyPreviewBackground();

            if (previewScrollOffset is not null)
                RestorePreviewScrollOffset(previewScrollOffset.Value);
        }
        finally { _updating = false; }
    }

    private void UpdateOutputDescription(TargetProfile target)
    {
        var description = "Direkt kopierbar; die Dokumentformatierung bleibt unabhängig erhalten.";
        var tooLong = false;
        if (target.MaximumLength is int maximumLength)
        {
            // Das MyChannel-Webformular zählt einen Zeilenumbruch als ein Zeichen.
            var length = _kcodeOutput.Text.ReplaceLineEndings("\n").Length;
            tooLong = length > maximumLength;
            description = $"Mehrzeilig direkt ins MyChannel-Feld kopierbar · {length} / {maximumLength} Zeichen";
            if (tooLong) description += " · Zeichengrenze überschritten";
        }
        _outputDescription.Text = description;
        _outputDescription.Foreground = new SolidColorBrush(tooLong ? Color.FromRgb(255, 163, 163) : Color.FromRgb(159, 183, 220));
    }

    private void RestorePreviewScrollOffset(double offset)
    {
        Dispatcher.BeginInvoke(() => GetScrollViewer(_preview)?.ScrollToVerticalOffset(offset), DispatcherPriority.Loaded);
    }

    private static ScrollViewer? GetScrollViewer(DependencyObject element)
    {
        if (element is ScrollViewer scrollViewer) return scrollViewer;

        for (var index = 0; index < VisualTreeHelper.GetChildrenCount(element); index++)
        {
            var child = GetScrollViewer(VisualTreeHelper.GetChild(element, index));
            if (child is not null) return child;
        }

        return null;
    }

    private static FlowDocument CloneDocument(FlowDocument source, TargetProfile target)
    {
        var clone = new FlowDocument { PagePadding = new Thickness(12), FontFamily = new FontFamily("Segoe UI"), FontSize = 16 };
        foreach (var sourceParagraph in source.Blocks.OfType<Paragraph>())
        {
            var paragraph = new Paragraph
            {
                TextAlignment = target.SupportsAlignment ? sourceParagraph.TextAlignment : TextAlignment.Left,
                Margin = new Thickness(0)
            };
            foreach (var inline in KCodeSerializer.EnumerateInlines(sourceParagraph.Inlines))
            {
                if (inline is LineBreak)
                {
                    paragraph.Inlines.Add(new LineBreak());
                    continue;
                }
                if (inline is not Run sourceRun) continue;
                var text = KCodeSerializer.TryGetRawKCode(sourceRun.Tag, out var rawKCode)
                    ? KCodeSerializer.TranslateRawKCode(sourceRun.Text, rawKCode, target)
                    : sourceRun.Text;
                var run = new Run(text) { Tag = sourceRun.Tag };
                paragraph.Inlines.Add(run);
            }
            clone.Blocks.Add(paragraph);
        }
        return clone;
    }

    private void ApplyPreviewBackground()
    {
        var colors = EnumerateRuns(_preview.Document).Select(run => (run.Foreground as SolidColorBrush)?.Color ?? Colors.Black).Distinct().ToList();
        if (colors.Count == 0) colors.Add(Colors.Black);
        var candidates = new[] { Color.FromRgb(255, 253, 245), Color.FromRgb(16, 28, 49), Color.FromRgb(106, 120, 144) };
        var background = candidates.MaxBy(candidate => colors.Min(color => ContrastRatio(color, candidate)));
        _preview.Background = new SolidColorBrush(background);
    }

    private static void ApplyPreviewFormatting(FlowDocument document, TargetProfile target)
    {
        foreach (var run in EnumerateRuns(document))
        {
            var format = KCodeSerializer.TranslateFormat(KCodeSerializer.FormatState.FromRun(run), target);
            run.FontFamily = new FontFamily("Segoe UI");
            run.FontSize = format.Size;
            run.Foreground = new SolidColorBrush(format.HasColor ? format.Color : Colors.Black);
            run.FontWeight = format.Bold ? FontWeights.Bold : FontWeights.Normal;
            run.FontStyle = format.Italic ? FontStyles.Italic : FontStyles.Normal;
        }
    }

    private static IEnumerable<Run> EnumerateRuns(FlowDocument document)
    {
        foreach (var paragraph in document.Blocks.OfType<Paragraph>())
            foreach (var run in EnumerateRuns(paragraph.Inlines))
                yield return run;
    }

    private static IEnumerable<Run> EnumerateRuns(InlineCollection inlines)
    {
        foreach (var inline in inlines)
        {
            if (inline is Run run) yield return run;
            else if (inline is Span span)
                foreach (var nested in EnumerateRuns(span.Inlines)) yield return nested;
        }
    }

    private static double ContrastRatio(Color first, Color second)
    {
        var lighter = Math.Max(RelativeLuminance(first), RelativeLuminance(second));
        var darker = Math.Min(RelativeLuminance(first), RelativeLuminance(second));
        return (lighter + 0.05) / (darker + 0.05);
    }

    private static double RelativeLuminance(Color color)
    {
        var channels = new[] { color.R / 255d, color.G / 255d, color.B / 255d };
        return 0.2126 * ToLinear(channels[0]) + 0.7152 * ToLinear(channels[1]) + 0.0722 * ToLinear(channels[2]);
    }

    private static double ToLinear(double channel) => channel <= 0.03928 ? channel / 12.92 : Math.Pow((channel + 0.055) / 1.055, 2.4);

}
