namespace KnuddelsHotkeys.Core;

public static class HotkeyNotation
{
    public const uint Alt = 0x0001;
    public const uint Control = 0x0002;
    public const uint Shift = 0x0004;
    public const uint Windows = 0x0008;

    public static bool TryParseModifiers(string text, out uint modifiers)
    {
        modifiers = 0;
        foreach (var part in text.Split('+', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            uint modifier = part.ToLowerInvariant() switch
            {
                "alt" => Alt,
                "strg" or "ctrl" => Control,
                "shift" => Shift,
                "win" or "windows" => Windows,
                _ => 0,
            };
            if (modifier == 0)
            {
                modifiers = 0;
                return false;
            }
            modifiers |= modifier;
        }
        return modifiers != 0;
    }

    public static bool TryParseVirtualKey(string text, out uint virtualKey)
    {
        var style = System.Globalization.NumberStyles.Integer;
        if (text.StartsWith("0x", StringComparison.OrdinalIgnoreCase))
        {
            return uint.TryParse(text[2..], System.Globalization.NumberStyles.HexNumber,
                System.Globalization.CultureInfo.InvariantCulture, out virtualKey);
        }
        if (text.Length == 1 && char.IsLetterOrDigit(text[0]))
        {
            virtualKey = char.ToUpperInvariant(text[0]);
            return true;
        }
        return uint.TryParse(text, style, System.Globalization.CultureInfo.InvariantCulture, out virtualKey);
    }

    public static string FormatModifiers(uint modifiers)
    {
        var parts = new List<string>();
        if ((modifiers & Control) != 0) parts.Add("Strg");
        if ((modifiers & Alt) != 0) parts.Add("Alt");
        if ((modifiers & Shift) != 0) parts.Add("Shift");
        if ((modifiers & Windows) != 0) parts.Add("Win");
        return string.Join('+', parts);
    }

    public static string Format(uint modifiers, uint virtualKey)
    {
        var modifierText = FormatModifiers(modifiers);
        var keyText = virtualKey is >= (uint)'0' and <= (uint)'9' or >= 0x41 and <= 0x5A
            ? ((char)virtualKey).ToString()
            : DisplayName(virtualKey);
        return string.IsNullOrEmpty(modifierText) ? keyText : $"{modifierText}+{keyText}";
    }

    private static string DisplayName(uint virtualKey) => virtualKey switch
    {
        0x2D => "Einfg",
        0x24 => "Pos1",
        0x23 => "Ende",
        0x2E => "Entf",
        >= 0x70 and <= 0x87 => $"F{virtualKey - 0x6F}",
        0xBA => ";",
        0xBB => "+",
        0xBC => ",",
        0xBD => "-",
        0xBE => ".",
        0xBF => "/",
        0xC0 => "^",
        0xDB => "Ü",
        0xDC => "#",
        0xDD => "+",
        0xDE => "Ä",
        _ => $"VK{virtualKey:X2}",
    };
}
