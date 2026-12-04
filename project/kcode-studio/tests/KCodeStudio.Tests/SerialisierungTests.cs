using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;

namespace KCodeStudio.Tests;

/// <summary>Stufe 1: Zeilenenden je Zielprofil, der gemeinsame Unterbau jeder KCode-Ausgabe.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class ZeilenendenTests
{
    private static readonly string NewLine = Environment.NewLine;

    public static TheoryData<string> MyChannelZiele => new() { "MyChannel-Thema", "Channelinfo / Zusatzinfo" };

    public static TheoryData<string, string> AndereZiele => new()
    {
        { "Channel (Desktop-App)", "#" }, { "K3 (Browserchat)", "#" }, { "Profil / Wildspace", "#" },
        { "Bot-Nachricht", "°#°" }, { "UserApp-Nachricht", "°#°" },
        { "MyChannel-Makro", Environment.NewLine }, { "Webseite / Forum", Environment.NewLine }
    };

    [Theory(DisplayName = "MyChannel-Ziele behalten echte Umbrüche, Leerzeilen und den letzten Umbruch")]
    [MemberData(nameof(MyChannelZiele))]
    public void MyChannelBehaeltEchteUmbrueche(string name) => WpfThread.Run(() =>
    {
        var target = KCode.Profil(name);
        KCode.Equal("Erste Zeile" + NewLine + NewLine + "Grüße" + NewLine,
            KCodeSerializer.Serialize(KCode.Document("Erste Zeile", "", "Grüße", ""), target), name + ": Leerzeilen und letzter Umbruch");

        var paragraph = new Paragraph(KCode.Run("A")) { TextAlignment = TextAlignment.Left };
        var span = new Span();
        span.Inlines.Add(KCode.Run("B"));
        span.Inlines.Add(new LineBreak());
        span.Inlines.Add(new LineBreak());
        span.Inlines.Add(KCode.Run("C"));
        paragraph.Inlines.Add(span);
        KCode.Equal("AB" + NewLine + NewLine + "C", KCodeSerializer.Serialize(new FlowDocument(paragraph), target),
            name + ": Umschalt+Enter innerhalb einer Spanne");
        KCode.Equal("A" + NewLine + "B" + NewLine + "C" + NewLine + "D",
            KCodeSerializer.Serialize(KCode.Document("A\r\nB\nC\rD"), target), name + ": eingefügte Umbrüche");
    });

    [Theory(DisplayName = "Andere Ziele behalten ihr Trennzeichen für Enter und Umschalt+Enter")]
    [MemberData(nameof(AndereZiele))]
    public void AndereZieleBehaltenTrennzeichen(string name, string separator) => WpfThread.Run(() =>
    {
        var target = KCode.Profil(name);
        KCode.Equal("A" + separator + "B", KCodeSerializer.Serialize(KCode.Document("A", "B"), target), name + ": Enter");
        var paragraph = new Paragraph(KCode.Run("A")) { TextAlignment = TextAlignment.Left };
        paragraph.Inlines.Add(new LineBreak());
        paragraph.Inlines.Add(KCode.Run("B"));
        KCode.Equal("A" + separator + "B", KCodeSerializer.Serialize(new FlowDocument(paragraph), target), name + ": Umschalt+Enter");
    });
}

/// <summary>Stufe 3: Eigenes der KCode-Ausgabe für MyChannel-Ziele und die Erkennung formatierten KCodes.</summary>
[Trait(Kategorie.Name, Kategorie.Serialisierung)]
public sealed class SerialisierungTests
{
    public static TheoryData<string> MyChannelZiele => ZeilenendenTests.MyChannelZiele;

    [Theory(DisplayName = "Channelverweis bleibt unverändert")]
    [MemberData(nameof(MyChannelZiele))]
    public void ChannelverweisBleibt(string name) => WpfThread.Run(() =>
        KCode.Equal("#CHANNELNAME", KCodeSerializer.Serialize(KCode.Document("#CHANNELNAME"), KCode.Profil(name)), name + ": Channelverweis"));

    [Theory(DisplayName = "Farbe, Größe, Fett, Kursiv und Link ergeben exakten KCode")]
    [MemberData(nameof(MyChannelZiele))]
    public void FormatierungErgibtExaktenKCode(string name) => WpfThread.Run(() =>
    {
        var formatted = new FlowDocument();
        var paragraph = new Paragraph();
        paragraph.Inlines.Add(new Run("Farbe") { Tag = (KCodeSerializer.FormatState.Default with
            { Color = Colors.Red, ColorCode = "RR", HasColor = true, Size = 20, Bold = true, Italic = true }).ToTag() });
        paragraph.Inlines.Add(new Run("°>Linktext|https://knuddels.de/<°")
            { Tag = new KCodeSerializer.RawKCode(KCodeSerializer.RawKCodeKind.Link) });
        formatted.Blocks.Add(paragraph);
        KCode.Equal("°RR°°20°_\"Farbe\"_°r°°>Linktext|https://knuddels.de/<°",
            KCodeSerializer.Serialize(formatted, KCode.Profil(name)), name + ": Farben, Größe, Fett, Kursiv und Link");
    });

    [Theory(DisplayName = "Gewöhnlicher Text wird nicht als formatierter KCode erkannt")]
    [InlineData("Hallo Welt")]
    [InlineData("Datei_name_test")]
    [InlineData("__init__")]
    [InlineData("_offen")]
    [InlineData("\"offen")]
    [InlineData("\" \"")]
    [InlineData("\\_Text\\_")]
    [InlineData("\\\"Text\\\"")]
    public void KeineFormaterkennungFuerKlartext(string text) =>
        Assert.False(KCodeSerializer.ContainsFormattedKCode(text), $"Keine Formaterkennung für {text}");
}
