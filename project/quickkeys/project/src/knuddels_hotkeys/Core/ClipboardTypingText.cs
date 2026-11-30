namespace KnuddelsHotkeys.Core;

/// <summary>Prüft die Nutzlast, bevor der Helfer irgendeine Tastatureingabe auslöst.</summary>
public static class ClipboardTypingText
{
    public const int MaximumLength = 4096;

    public static bool TryValidate(string text, out string error)
    {
        error = string.IsNullOrWhiteSpace(text) ? "Die Zwischenablage enthält keinen Text." :
            text.Length > MaximumLength ? "Der Tastaturhelfer übernimmt höchstens 4096 UTF-16-Codeeinheiten auf einmal." :
            text.Any(character => char.IsControl(character) || character is '\u2028' or '\u2029')
                ? "Der Text enthält Zeilenumbrüche oder Steuerzeichen. Bitte zuerst einen einzeiligen Text kopieren." :
                !IsMacro(text) ? "Die Makrotaste übernimmt ausschließlich /macro-Befehle aus der Zwischenablage." :
                string.Empty;
        return error.Length == 0;
    }

    private static bool IsMacro(string text)
    {
        if (!text.StartsWith("/macro ", StringComparison.OrdinalIgnoreCase)) return false;
        var command = text.AsSpan(7);
        var separator = command.IndexOf(':');
        var name = separator < 0 ? command : command[..separator];
        if (name.IsEmpty || !char.IsAsciiLetter(name[0])) return false;
        foreach (var character in name)
            if (!char.IsAsciiLetterOrDigit(character) && character is not '_' and not '-') return false;
        return true;
    }
}
