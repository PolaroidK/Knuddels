namespace KnuddelsHotkeys.Core;

public sealed record HotkeyRegistration(Snippet Snippet, uint Modifiers, uint VirtualKey);

public static class HotkeyRegistrations
{
    public static IReadOnlyList<HotkeyRegistration> Expand(IEnumerable<Snippet> snippets)
    {
        var registrations = new List<HotkeyRegistration>();
        foreach (var snippet in snippets)
        {
            registrations.Add(new HotkeyRegistration(snippet, snippet.Modifiers, snippet.VirtualKey));
            if ((snippet.Modifiers & HotkeyNotation.Alt) != 0 &&
                snippet.VirtualKey is >= (uint)'0' and <= (uint)'9')
            {
                registrations.Add(new HotkeyRegistration(snippet, snippet.Modifiers,
                    0x60u + snippet.VirtualKey - (uint)'0'));
            }
        }
        return registrations;
    }
}
