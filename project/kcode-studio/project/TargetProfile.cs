using System.Globalization;
using System.Text;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;
using Color = System.Windows.Media.Color;

namespace KCodeStudio;

public sealed record FontSizePreset(string Name, int Size);

public sealed record TargetProfile(
    string Name,
    string LineBreak,
    bool SupportsAlignment = false,
    bool SupportsComponents = false,
    bool SupportsChannelColors = true,
    bool SupportsLinks = true,
    bool SupportsTextFormatting = true,
    int MaximumFontSize = 300,
    bool EscapeHash = false,
    int? MaximumLength = null,
    IReadOnlyList<FontSizePreset>? FontSizePresets = null,
    bool SupportsChannelReferences = false)
{
    public static readonly IReadOnlyList<TargetProfile> All =
    [
        new("Channel (Desktop-App)", "#", EscapeHash: true),
        new("K3 (Browserchat)", "#", EscapeHash: true),
        // Das erneuerte MyChannel-Fenster unterstützt KCode und echte Zeilenumbrüche.
        new("MyChannel-Thema", Environment.NewLine, MaximumLength: 250,
            FontSizePresets: [new("Klein", 11), new("Groß", 20), new("Sehr groß", 26)], SupportsChannelReferences: true),
        new("Channelinfo / Zusatzinfo", Environment.NewLine, MaximumLength: 2000, SupportsChannelReferences: true),
        // Jede Zeile definiert hier eine eigene, zufällig auswählbare Makroantwort.
        new("MyChannel-Makro", Environment.NewLine, SupportsLinks: false),
        new("Profil / Wildspace", "#", SupportsAlignment: true, SupportsChannelColors: false, MaximumFontSize: 30, EscapeHash: true),
        new("Bot-Nachricht", "°#°", SupportsAlignment: true, SupportsComponents: true),
        new("UserApp-Nachricht", "°#°", SupportsAlignment: true, SupportsComponents: true),
        new("Webseite / Forum", Environment.NewLine, SupportsChannelColors: false, SupportsLinks: false, SupportsTextFormatting: false)
    ];
}
