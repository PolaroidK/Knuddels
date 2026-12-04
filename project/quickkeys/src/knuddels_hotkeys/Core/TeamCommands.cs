namespace KnuddelsHotkeys.Core;

/// <summary>A guarded template selected while the Context Menu key is held.</summary>
public sealed record TeamCommand(uint VirtualKey, string Text, string Description)
{
    public string KeyLabel => VirtualKey == 0xBA ? "Ü" : ((char)VirtualKey).ToString();
}

public static class TeamCommands
{
    public static IReadOnlyList<TeamCommand> All { get; } =
    [
        new('Q', "/mute", "Zeigt die lokale und globale Muteliste."),
        new('W', "/mute NICK:GRUND", "Setzt NICK lokal auf die Muteliste."),
        new('E', "/mute +NICK:GRUND", "Setzt NICK global auf die Muteliste."),
        new('R', "/mute !NICK", "Entfernt NICK von der lokalen Muteliste."),
        new('T', "/mute -NICK", "Entfernt NICK von der globalen Muteliste."),
        new('Z', "/cl", "Zeigt die Channellockliste."),
        new('U', "/cl NICK:GRUND", "Sperrt NICK für den aktuellen Channel."),
        new('I', "/cl !NICK", "Entfernt NICK von der Channellockliste."),
        new('O', "/w +NICK", "Öffnet das Profil von NICK."),
        new('P', "/comment NICK:GRUND", "Fügt einen Team-Kommentar zu NICK ein."),
        new(0xBA, "/clearreadme NICK:COMMENT", "Löscht die Readme und ergänzt die Admininfo."),
        new('A', "/lockw2 NICK:TAB:COMMENT", "Sperrt ein Whois2-Tab für Besucher."),
        new('S', "/lockw2 NICK:COMMENT", "Sperrt die vollständige Whois2 inklusive Readme."),
    ];
}
