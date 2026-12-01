using System.Globalization;
using System.Reflection;
using System.Text;

namespace Aufbereitung;

public static class TextCleanup
{
    // Unicode 17: vollständige Emoji-Eigenschaft, ohne normale Ziffern, # und *.
    static readonly (int First, int Last)[] Emoji = LoadEmoji();
    static (int, int)[] LoadEmoji()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Aufbereitung.Unicode.emoji-data.txt")
            ?? throw new InvalidOperationException("Emoji-Daten fehlen.");
        using var reader = new StreamReader(stream);
        var ranges = new List<(int, int)>();
        while (reader.ReadLine() is string line)
        {
            var fields = line.Split('#')[0].Split(';', StringSplitOptions.TrimEntries);
            if (fields.Length != 2 || fields[1] != "Emoji") continue;
            var ends = fields[0].Split("..");
            int first = Convert.ToInt32(ends[0], 16), last = Convert.ToInt32(ends[^1], 16);
            if (first > '9') ranges.Add((first, last));
        }
        return ranges.ToArray();
    }
    public static string RemoveEmoji(string text)
    {
        var result = new StringBuilder();
        var elements = StringInfo.GetTextElementEnumerator(text);
        while (elements.MoveNext())
        {
            string element = elements.GetTextElement();
            var runes = element.EnumerateRunes().ToArray();
            bool decorative = runes.Any(r => r.Value == 0x20E3 || Emoji.Any(e => r.Value >= e.First && r.Value <= e.Last)
                || Rune.GetUnicodeCategory(r) == UnicodeCategory.OtherSymbol);
            if (decorative) { result.Append(' '); continue; }
            foreach (var rune in runes)
            {
                // Lose Emoji-Komponenten und unsichtbare Überreste ebenfalls entfernen.
                if (rune.Value is 0x200D or 0xFE0E or 0xFE0F or >= 0xE0020 and <= 0xE007F) continue;
                result.Append(Rune.IsControl(rune) ? " " : rune.ToString());
            }
        }
        return result.ToString();
    }
}
