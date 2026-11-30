using System.Globalization;
using System.Text;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;
using Color = System.Windows.Media.Color;

namespace KCodeStudio;

public static partial class KCodeSerializer
{
    private static readonly IReadOnlyDictionary<Color, string> NamedColors = new Dictionary<Color, string>
    {
        [Color.FromRgb(128, 128, 128)] = "A", [Colors.Blue] = "B", [Colors.Cyan] = "C",
        [Color.FromRgb(64, 64, 64)] = "D", [Color.FromRgb(0, 172, 0)] = "E",
        [Colors.Lime] = "G", [Colors.Black] = "K", [Color.FromRgb(192, 192, 192)] = "L",
        [Colors.Magenta] = "M", [Color.FromRgb(150, 74, 0)] = "N", [Color.FromRgb(255, 200, 0)] = "O",
        [Color.FromRgb(255, 175, 175)] = "P", [Colors.Red] = "R", [Colors.White] = "W", [Colors.Yellow] = "Y"
    };

    public static string Serialize(FlowDocument document, TargetProfile target)
    {
        var output = new StringBuilder();
        var previousAlignment = "LEFT";
        var paragraphs = document.Blocks.OfType<Paragraph>().ToList();
        for (var index = 0; index < paragraphs.Count; index++)
        {
            var alignment = GetAlignmentCode(paragraphs[index].TextAlignment);
            if (target.SupportsAlignment && alignment != previousAlignment)
            {
                output.Append($"°>{alignment}<°");
                previousAlignment = alignment;
            }
            foreach (var inline in EnumerateInlines(paragraphs[index].Inlines))
            {
                if (inline is LineBreak)
                {
                    output.Append(target.LineBreak);
                    continue;
                }
                if (inline is not Run run) continue;
                if (TryGetRawKCode(run.Tag, out var rawKCode))
                {
                    output.Append(TranslateRawKCode(run.Text, rawKCode, target));
                    continue;
                }
                var next = TranslateFormat(FormatState.FromRun(run), target);
                if (target.SupportsTextFormatting) AppendOpeningFormat(output, next);
                var text = target.SupportsTextFormatting ? Escape(run.Text, target) : run.Text;
                output.Append(text.ReplaceLineEndings(target.LineBreak));
                if (target.SupportsTextFormatting) AppendClosingFormat(output, next);
            }

            if (index < paragraphs.Count - 1)
                output.Append(target.LineBreak);
        }

        // Alignment commands remain active until another alignment command follows.
        // Always close a centered/right/justified final paragraph explicitly.
        if (target.SupportsAlignment && previousAlignment != "LEFT")
            output.Append("°>LEFT<°");

        return output.ToString();
    }

    public enum RawKCodeKind
    {
        Literal,
        Link,
        Component,
        DottedLineBreak
    }

    public sealed record RawKCode(RawKCodeKind Kind);

    public static bool TryGetRawKCode(object? tag, out RawKCode rawKCode)
    {
        if (tag is RawKCode raw)
        {
            rawKCode = raw;
            return true;
        }

        // Documents from older versions did not retain the source category.
        // Treat them conservatively so a target change never emits unsupported syntax.
        rawKCode = new RawKCode(RawKCodeKind.Component);
        return tag is string legacyTag && legacyTag == "KCodeStudio.RawKCode";
    }

    public static string TranslateRawKCode(string code, RawKCode rawKCode, TargetProfile target) => rawKCode.Kind switch
    {
        RawKCodeKind.Literal => code,
        RawKCodeKind.DottedLineBreak => target.SupportsComponents ? code : target.LineBreak,
        RawKCodeKind.Link when target.SupportsLinks => code,
        RawKCodeKind.Link => GetLinkText(code),
        RawKCodeKind.Component when target.SupportsComponents => code,
        _ => string.Empty
    };

    internal static FormatState TranslateFormat(FormatState format, TargetProfile target)
    {
        if (!target.SupportsTextFormatting) return FormatState.Default;
        var translated = !target.SupportsChannelColors && format.ColorCode is not null
            ? format with { ColorCode = null }
            : format;
        return translated with { Size = Math.Clamp(translated.Size, 1, target.MaximumFontSize) };
    }

    private static string GetLinkText(string code)
    {
        const string suffix = "<°";
        if (!code.EndsWith(suffix, StringComparison.Ordinal)) return string.Empty;

        // KFramework optimizes adjacent KCode tags. A colored link can
        // therefore arrive as °BB>Text|/command<° instead of °BB°°>…<°.
        // Everything before the first > is formatting state, not link text.
        var linkStart = code.IndexOf('>');
        if (linkStart < 1) return string.Empty;
        var content = code[(linkStart + 1)..^suffix.Length];
        var separator = content.IndexOf('|');
        if (separator < 0) return content.StartsWith("/w ", StringComparison.Ordinal) ? content[3..] : content;
        var firstPart = content[..separator];
        var secondPart = content[(separator + 1)..];
        return IsLinkAction(firstPart) && !IsLinkAction(secondPart) ? secondPart : firstPart;
    }

    private static string GetAlignmentCode(TextAlignment alignment) => alignment switch
    {
        TextAlignment.Center => "CENTER",
        TextAlignment.Right => "RIGHT",
        TextAlignment.Justify => "JUSTIFY",
        _ => "LEFT"
    };

    internal static IEnumerable<Inline> EnumerateInlines(InlineCollection inlines)
    {
        foreach (var inline in inlines)
        {
            switch (inline)
            {
                case Span span:
                    foreach (var nested in EnumerateInlines(span.Inlines)) yield return nested;
                    break;
                default:
                    yield return inline;
                    break;
            }
        }
    }

    private static void AppendOpeningFormat(StringBuilder output, FormatState format)
    {
        if (format.HasColor)
            output.Append(format.ColorCode is not null ? $"°{format.ColorCode}°" : $"°{ToColorCode(format.Color)}°");
        if (Math.Abs(format.Size - FormatState.Default.Size) > 0.1)
            output.Append($"°{Math.Clamp((int)Math.Round(format.Size), 1, 300)}°");
        if (format.Bold) output.Append('_');
        if (format.Italic) output.Append('"');
    }

    private static void AppendClosingFormat(StringBuilder output, FormatState format)
    {
        if (format.Italic) output.Append('"');
        if (format.Bold) output.Append('_');
        if (format.HasColor || Math.Abs(format.Size - FormatState.Default.Size) > 0.1)
            output.Append("°r°");
    }

    private static string ToColorCode(Color color) =>
        NamedColors.TryGetValue(color, out var code)
            ? code
            : $"[{color.R.ToString(CultureInfo.InvariantCulture)},{color.G.ToString(CultureInfo.InvariantCulture)},{color.B.ToString(CultureInfo.InvariantCulture)}]";

    private static string Escape(string text, TargetProfile target)
    {
        var escaped = text.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("_", "\\_")
            .Replace("°", "\\°").Replace("§", "\\§");
        return target.EscapeHash ? escaped.Replace("#", "\\#") : escaped;
    }

    public readonly record struct FormatState(Color Color, string? ColorCode, bool HasColor, double Size, bool Bold, bool Italic)
    {
        private const string TagPrefix = "KCodeStudio.Style|";

        public static FormatState Default => new(Colors.Black, null, false, 16, false, false);

        public string ToTag() => string.Join("|", TagPrefix.TrimEnd('|'), Color.R, Color.G, Color.B,
            ColorCode ?? string.Empty, HasColor ? "1" : "0", Size.ToString(CultureInfo.InvariantCulture), Bold ? "1" : "0", Italic ? "1" : "0");

        public static bool TryFromTag(object? value, out FormatState format)
        {
            format = Default;
            if (value is not string tag || !tag.StartsWith(TagPrefix, StringComparison.Ordinal)) return false;
            var parts = tag.Split('|');
            if (parts.Length != 9 || !byte.TryParse(parts[1], out var red) || !byte.TryParse(parts[2], out var green) ||
                !byte.TryParse(parts[3], out var blue) || !double.TryParse(parts[6], NumberStyles.Float, CultureInfo.InvariantCulture, out var size))
                return false;
            format = new FormatState(Color.FromRgb(red, green, blue), string.IsNullOrWhiteSpace(parts[4]) ? null : parts[4],
                parts[5] == "1", size, parts[7] == "1", parts[8] == "1");
            return true;
        }

        public static FormatState FromRun(Run run)
        {
            if (TryFromTag(run.Tag, out var taggedFormat)) return taggedFormat;
            var brush = run.Foreground as SolidColorBrush;
            var colorCode = run.Tag as string;
            if (colorCode is not ("BB" or "RR")) colorCode = null;
            return new FormatState(
                brush?.Color ?? Colors.Black,
                colorCode,
                colorCode is not null || brush?.Color != Colors.Black,
                run.FontSize > 0 ? run.FontSize : 16,
                run.FontWeight.ToOpenTypeWeight() >= FontWeights.SemiBold.ToOpenTypeWeight(),
                run.FontStyle == FontStyles.Italic || run.FontStyle == FontStyles.Oblique);
        }
    }
}
