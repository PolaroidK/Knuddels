namespace KnuddelsHotkeys.Core;

/// <summary>Eigene Belegung für den Tastaturhelfer, unabhängig von den Textbausteinen.</summary>
public sealed record ClipboardTypingSettings(
    bool Enabled = true,
    uint Modifiers = HotkeyNotation.Alt,
    uint VirtualKey = 0x2D,
    int TypeDelayMilliseconds = 10)
{
    public string Hotkey => HotkeyNotation.Format(Modifiers, VirtualKey);

    public bool TryValidate(IEnumerable<Snippet> snippets, out string error)
    {
        error = string.Empty;
        if (Modifiers == 0 || (Modifiers & ~0xFu) != 0 || VirtualKey is < 0x08 or > 0xFE ||
            VirtualKey is 0x0D or 0x10 or 0x11 or 0x12 or 0x1B or 0x5B or 0x5C or >= 0xA0 and <= 0xA5)
            error = "Für den Tastaturhelfer eine Taste mit Alt, Strg, Shift oder Win wählen; Enter und Escape sind ausgeschlossen.";
        else if (TypeDelayMilliseconds is < 1 or > 100)
            error = "Die Tippverzögerung des Tastaturhelfers muss zwischen 1 und 100 ms liegen.";
        else if (Enabled && HotkeyRegistrations.Expand(snippets).Any(item =>
                     item.Modifiers == Modifiers && item.VirtualKey == VirtualKey))
            error = $"{Hotkey} ist bereits durch einen QuickKey belegt. Für den Tastaturhelfer eine andere Kombination wählen.";
        return error.Length == 0;
    }
}
