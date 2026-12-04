using System.Globalization;
using System.Text;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;
using Color = System.Windows.Media.Color;

namespace KCodeStudio;

public static partial class KCodeSerializer
{
    public sealed record ImportedToken(
        string Text,
        FormatState Format,
        bool IsLineBreak = false,
        TextAlignment? Alignment = null,
        RawKCode? RawKCode = null);

    public static bool ContainsFormattedKCode(string kcode)
    {
        var boldStart = -1;
        var italicStart = -1;
        for (var index = 0; index < kcode.Length; index++)
        {
            var character = kcode[index];
            if (character == '\\' && index + 1 < kcode.Length)
            {
                index++;
                continue;
            }

            if (character is '_' or '"')
            {
                ref var start = ref (character == '_' ? ref boldStart : ref italicStart);
                var isDoubleDelimiter = start > 0 && kcode[start - 1] == character
                    && index + 1 < kcode.Length && kcode[index + 1] == character;
                if (start >= 0 && !isDoubleDelimiter && IsStyleBoundary(kcode, index + 1)
                    && !kcode.AsSpan(start + 1, index - start - 1).Trim().IsEmpty)
                    return true;
                start = IsStyleBoundary(kcode, index - 1) ? index : -1;
                continue;
            }

            if (character != '°') continue;
            var closingIndex = kcode.IndexOf('°', index + 1);
            if (closingIndex < 0) continue;

            var format = FormatState.Default;
            var code = kcode[(index + 1)..closingIndex];
            if (TryReadFormatCode(code, ref format, out _, out _) || IsPreservableKCodeConstruct(code)) return true;
            index = closingIndex;
        }

        return false;
    }

    private static bool IsStyleBoundary(string text, int index) =>
        index < 0 || index >= text.Length || !char.IsLetterOrDigit(text[index]);

    public static IReadOnlyList<ImportedToken> ParseFormattedKCode(string kcode, TargetProfile? target = null)
    {
        var tokens = new List<ImportedToken>();
        var text = new StringBuilder();
        var format = FormatState.Default;

        void FlushText()
        {
            if (text.Length == 0) return;
            tokens.Add(new ImportedToken(text.ToString(), format));
            text.Clear();
        }

        for (var index = 0; index < kcode.Length; index++)
        {
            var character = kcode[index];
            if (character == '\\' && index + 1 < kcode.Length)
            {
                if (kcode[index + 1] == '#' && target?.SupportsChannelReferences == true)
                {
                    FlushText();
                    tokens.Add(new ImportedToken("\\#", format, RawKCode: new RawKCode(RawKCodeKind.Literal)));
                    index++;
                    continue;
                }
                text.Append(kcode[++index]);
                continue;
            }

            if (character == '\r') continue;
            if (character == '\n' || (character == '#' && target?.SupportsChannelReferences != true))
            {
                FlushText();
                tokens.Add(new ImportedToken(string.Empty, format, IsLineBreak: true));
                continue;
            }

            if (character == '_' || character == '"')
            {
                FlushText();
                format = character == '_' ? format with { Bold = !format.Bold } : format with { Italic = !format.Italic };
                continue;
            }

            if (character == '°')
            {
                var closingIndex = kcode.IndexOf('°', index + 1);
                var nextFormat = format;
                if (closingIndex >= 0 && TryReadFormatCode(kcode[(index + 1)..closingIndex], ref nextFormat, out var alignment, out var lineBreak))
                {
                    FlushText();
                    format = nextFormat;
                    if (alignment is not null) tokens.Add(new ImportedToken(string.Empty, format, Alignment: alignment));
                    if (lineBreak) tokens.Add(new ImportedToken(string.Empty, format, IsLineBreak: true));
                    index = closingIndex;
                    continue;
                }

                if (closingIndex >= 0)
                {
                    // Keep syntax the editor does not model yet (for example
                    // UserApp components) intact. Treating it as plain text
                    // would escape its degree signs on the next serialization
                    // and silently corrupt valid KCode.
                    FlushText();
                    var rawCode = kcode[index..(closingIndex + 1)];
                    var kind = GetRawKCodeKind(rawCode);
                    tokens.Add(new ImportedToken(rawCode, format, RawKCode: new RawKCode(kind)));
                    index = closingIndex;
                    continue;
                }
            }

            text.Append(character);
        }

        FlushText();
        return tokens;
    }

    private static bool IsPreservableKCodeConstruct(string code) =>
        code.StartsWith('>') || code.StartsWith('{') || IsCompactLinkOrComponent(code) || code is "-" or "#!" || IsCombinedFormatCode(code);

    private static bool IsCompactLinkOrComponent(string code) =>
        code.EndsWith('<') && code.Contains('>');

    // KFramework also emits compact combinations such as °12BB+0000°.
    // The studio does not yet expose every combined flag as a separate editor
    // control, but it must recognize and retain them rather than escaping them
    // as plain text during an automatic paste import.
    private static bool IsCombinedFormatCode(string code)
    {
        var index = 0;
        while (index < code.Length && char.IsAsciiDigit(code[index])) index++;
        if (index == 0 || code.Length < index + 2) return false;
        if (code[index..].StartsWith("BB", StringComparison.Ordinal) || code[index..].StartsWith("RR", StringComparison.Ordinal))
            index += 2;
        else return false;

        if (index == code.Length) return true;
        if (code.Length != index + 5 || code[index] != '+') return false;
        return code[(index + 1)..].All(Uri.IsHexDigit);
    }

    private static RawKCodeKind GetRawKCodeKind(string code) => code switch
    {
        "°#!°" => RawKCodeKind.DottedLineBreak,
        "°-°" => RawKCodeKind.Component,
        _ when IsLinkCode(code) => RawKCodeKind.Link,
        _ when code.StartsWith("°>", StringComparison.Ordinal) || code.StartsWith("°{", StringComparison.Ordinal) ||
               IsCompactLinkOrComponent(code[1..^1]) => RawKCodeKind.Component,
        _ => RawKCodeKind.Literal
    };

    private static bool IsLinkCode(string code)
    {
        if (!code.EndsWith("<°", StringComparison.Ordinal)) return false;
        var content = code[1..^1];
        var linkStart = content.IndexOf('>');
        if (linkStart < 0) return false;
        var linkContent = content[(linkStart + 1)..^1];
        if (linkContent.Contains('{') || linkContent.Contains("<>", StringComparison.Ordinal)) return false;

        var separator = linkContent.IndexOf('|');
        var firstPart = separator < 0 ? linkContent : linkContent[..separator];
        if (IsImagePath(firstPart)) return false;
        if (separator >= 0) return linkContent.IndexOf('|', separator + 1) < 0;
        return IsLinkAction(firstPart);
    }

    private static bool IsLinkAction(string text) =>
        text.StartsWith('/') || text.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
        || text.StartsWith("http://", StringComparison.OrdinalIgnoreCase);

    private static bool IsImagePath(string text)
    {
        var suffixStart = text.IndexOfAny(['?', '#']);
        var path = suffixStart < 0 ? text : text[..suffixStart];
        var extensionStart = path.LastIndexOf('.');
        if (extensionStart < 0) return false;
        return path[(extensionStart + 1)..].ToLowerInvariant() is "gif" or "png" or "jpg" or "jpeg"
            or "webp" or "bmp" or "svg" or "apng" or "ico";
    }

    private static bool TryReadFormatCode(string code, ref FormatState format, out TextAlignment? alignment, out bool lineBreak)
    {
        alignment = null;
        lineBreak = false;
        if (code == "#")
        {
            lineBreak = true;
            return true;
        }

        if (code == "r")
        {
            format = format with { Color = Colors.Black, ColorCode = null, HasColor = false, Size = FormatState.Default.Size };
            return true;
        }

        // The UserApp messages in practice also use the lowercase spelling
        // (°>center<° / °>left<°). Normalize it on import and serialize the
        // canonical uppercase spelling from KFramework.
        alignment = code.ToUpperInvariant() switch
        {
            ">LEFT<" => TextAlignment.Left,
            ">CENTER<" => TextAlignment.Center,
            ">RIGHT<" => TextAlignment.Right,
            ">JUSTIFY<" => TextAlignment.Justify,
            _ => null
        };
        if (alignment is not null) return true;

        if (code is "BB" or "RR")
        {
            format = format with { Color = code == "BB" ? Colors.Blue : Colors.Red, ColorCode = code, HasColor = true };
            return true;
        }

        var namedColor = NamedColors.FirstOrDefault(entry => entry.Value == code);
        if (!namedColor.Equals(default(KeyValuePair<Color, string>)))
        {
            format = format with { Color = namedColor.Key, ColorCode = null, HasColor = true };
            return true;
        }

        if (code.Length > 2 && code[0] == '[' && code[^1] == ']')
        {
            var channels = code[1..^1].Split(',');
            if (channels.Length == 3 && byte.TryParse(channels[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out var red) &&
                byte.TryParse(channels[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out var green) &&
                byte.TryParse(channels[2], NumberStyles.Integer, CultureInfo.InvariantCulture, out var blue))
            {
                format = format with { Color = Color.FromRgb(red, green, blue), ColorCode = null, HasColor = true };
                return true;
            }
        }

        if (int.TryParse(code, NumberStyles.Integer, CultureInfo.InvariantCulture, out var size) && size is >= 1 and <= 300)
        {
            format = format with { Size = size };
            return true;
        }

        return false;
    }

}
