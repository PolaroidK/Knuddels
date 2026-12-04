namespace KnuddelsHotkeys.Core;

public sealed record AppConfiguration(
    bool Enabled,
    bool GuardEnabled,
    IReadOnlyList<string> GuardKeywords,
    SendSettings SendSettings,
    int RepeatGuardMilliseconds,
    OverlaySettings Overlay,
    IReadOnlyList<Snippet> Snippets)
{
    public ClipboardTypingSettings ClipboardTyping { get; init; } = new();

    public static AppConfiguration Default { get; } = new(
        Enabled: true,
        GuardEnabled: true,
        GuardKeywords: [],
        SendSettings: new SendSettings(),
        RepeatGuardMilliseconds: 500,
        Overlay: new OverlaySettings(),
        Snippets: DefaultSnippets.Create());
}

public static class DefaultSnippets
{
    public static IReadOnlyList<Snippet> Create()
    {
        Snippet[] snippets =
        [
            Fixed("fixed-0", "Channelinfo", '0', "Bitte beachte die Channelregeln, siehe auch °>/info<°."),
            Fixed("fixed-1", "Umgangston", '1', "Achte bitte künftig auf einen respektvollen und sachlichen Umgangston, siehe auch °>/info<°."),
            Fixed("fixed-2", "Sexuelle Anfragen", '2', "Sexuelle Anfragen gehören nicht in diesen Channel. Bitte beachte dazu auch unsere °>/info<°."),
            Fixed("fixed-3", "Ungenaue Formulierung", '3', "Formuliere Anfragen bitte genauer, um Doppeldeutigkeit zu vermeiden. Beachte dazu unsere °>/info<°."),
            Fixed("fixed-4", "Spam", '4', "Spam ist im Channel nicht erwünscht. Bitte beachte unsere °>/info<°."),
            Fixed("fixed-5", "Rollenbezeichnungen", '5', "Fragen zu Rollenbezeichnungen gehören nicht in den Channel. Bitte beachte unsere °>/info<°."),
            Fixed("fixed-6", "Kontaktdaten", '6', "Anfragen nach Kontaktdaten gehören nicht in den Channel. Bitte beachte unsere °>/info<°."),
            Fixed("fixed-7", "Medieninhalte", '7', "Anfragen nach Medieninhalten gehören nicht in den Channel. Bitte beachte unsere °>/info<°."),
            Fixed("fixed-8", "Diskriminierung", '8', "Diskriminierende oder extremistische Aussagen sind nicht erwünscht. Bitte beachte unsere °>/info<°."),
            Fixed("fixed-9", "Großschrift / Farben", '9', "Verwende Großschrift, Fettdruck oder Farben bitte nur sparsam, siehe auch °>/info<°."),
            Fixed("fixed-11", "Admin-Zeit", 'Z', "/admin ?time", sendEnter: true),
            Fixed("fixed-12", "Herz", 0xBC, "♥"),
        ];
        return snippets;
    }

    private static Snippet Fixed(string fixedId, string label, uint key, string text, bool sendEnter = false) =>
        new(label, 0x0001, key, text, sendEnter, SendMethod.Type, fixedId);
}
