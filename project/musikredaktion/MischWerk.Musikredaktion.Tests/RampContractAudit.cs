using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static void RampContractAudit()
    {
        using var examples = JsonDocument.Parse(File.ReadAllText(TestPaths.RampExamples));
        foreach (var example in examples.RootElement.EnumerateArray())
        {
            var value = RampMetadataFormat.Parse(example.GetProperty("payload").GetRawText());
            Check(RampMetadataFormat.Parse(RampMetadataFormat.Serialize(value)) == value,
                "Ramp-Vertrag: gemeinsamer Testvektor bleibt vollständig erhalten: " + example.GetProperty("id").GetString());
            Check(value.AllowsCountdown == (value.State is "estimated" or "corrected"),
                "Ramp-Vertrag: nur geschätzte oder ausdrücklich korrigierte Marken erlauben Countdown: " + value.State);
        }
        var known = RampMetadataFormat.Parse(examples.RootElement[0].GetProperty("payload").GetRawText());
        string json = RampMetadataFormat.Serialize(known);
        static bool Rejected(Action action) { try { action(); return false; } catch (InvalidDataException) { return true; } }
        Check(Rejected(() => RampMetadataFormat.Parse("{\"schema\":1," + json[1..])), "Ramp-Vertrag: doppelte JSON-Schlüssel sind ungültig");
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { RampMs = -1 })), "Ramp-Vertrag: negative Zeit wird nicht als Stimme ab Beginn umgedeutet");
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { RampMs = 120001 })), "Ramp-Vertrag: Marke außerhalb des Analyseumfangs wird abgelehnt");
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { Origin = "manual" })), "Ramp-Vertrag: automatische Schätzung darf nicht als manuell bestätigt auftreten");
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { Scope = "local" })), "Ramp-Vertrag: lokale Daten tragen keine vorgetäuschte Katalogkennung");
        // Kennungen folgen demselben Muster wie Backend und Studio: ^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { Method = "htdemucs/yamnet" }))
            && Rejected(() => RampMetadataFormat.Serialize(known with { AnalysisVersion = "v1/2" })),
            "Ramp-Vertrag: Methode und Analyseversion enthalten keinen Schrägstrich");
        Check(Rejected(() => RampMetadataFormat.Serialize(known with { Method = "-start" }))
            && Rejected(() => RampMetadataFormat.Serialize(known with { AnalysisVersion = ".v1" }))
            && Rejected(() => RampMetadataFormat.Serialize(known with { CatalogId = "_katalog" })),
            "Ramp-Vertrag: Kennungen beginnen mit Buchstabe oder Ziffer");
        Check(RampMetadataFormat.Parse(RampMetadataFormat.Serialize(known with { Method = new string('m', 128), AnalysisVersion = "A1_b.c-2" })).Method!.Length == 128
            && Rejected(() => RampMetadataFormat.Serialize(known with { Method = new string('m', 129) }))
            && Rejected(() => RampMetadataFormat.Serialize(known with { CatalogId = new string('c', 129) })),
            "Ramp-Vertrag: Kennungen sind auf 128 Zeichen begrenzt");
        Check(RampMetadataFormat.Parse(RampMetadataFormat.Serialize(known with { UncertaintyMs = known.DurationMs })).UncertaintyMs == known.DurationMs
            && Rejected(() => RampMetadataFormat.Serialize(known with { UncertaintyMs = known.DurationMs + 1 })),
            "Ramp-Vertrag: Unsicherheit ist höchstens so lang wie die Titeldauer");
        Check(RampMetadataFormat.Parse(RampMetadataFormat.Serialize(known with { UpdatedUtc = "2026-11-28T10:00:00.1234567Z" })).UpdatedUtc.Length == 28
            && Rejected(() => RampMetadataFormat.Serialize(known with { UpdatedUtc = "2026-11-28T10:00:00.12345678Z" })),
            "Ramp-Vertrag: Zeitstempel erlauben höchstens sieben Nachkommastellen");

        string folder = Path.Combine(_root, "Ramp-Tags"); Directory.CreateDirectory(folder);
        string source = Path.Combine(folder, "Quelle.mp3"), prepared = Path.Combine(folder, "Vorbereitete-Kopie.mp3");
        File.Copy(AudioFixture, source);
        byte[] cover = Enumerable.Range(0, 70000).Select(index => (byte)(index % 251)).ToArray();
        using (var tags = TagLib.File.Create(source))
        {
            var id3 = (TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true); id3.Version = 3;
            tags.Tag.Title = "Größe und Gefühl"; tags.Tag.Performers = ["Prüfkünstler"]; tags.Tag.Genres = ["Rock"]; tags.Tag.Year = 1995;
            tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(cover)) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }];
            TagLib.Id3v2.UserTextInformationFrame.Get(id3, "FREMDES_FELD", true).Text = ["Andere Angaben unverändert"];
            tags.Save();
        }
        string before = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(source)));
        string audioHash = SharedAudioMetadata.AudioIdentity(source, CancellationToken.None)!;
        File.Copy(source, prepared);
        var payload = known with { AudioSha256 = audioHash, RampMs = 1840, DurationMs = 6000, AnalyzedUntilMs = 6000 };
        RampTagCodec.WritePreparedCopy(prepared, payload, audioHash);
        Check(RampTagCodec.Read(prepared, audioHash) == payload, "Ramp-Tag: strukturierter ID3v2.3-Tag liest alle Vertragsfelder zurück");
        Check(Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(source))) == before
            && SharedAudioMetadata.AudioIdentity(prepared, CancellationToken.None) == audioHash,
            "Ramp-Tag: Quelldatei bleibt bytegleich und Tagänderung verändert keine Audionutzdaten");
        using (var tags = TagLib.File.Create(prepared))
        {
            var id3 = (TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, false);
            Check(id3.Version == 3 && tags.Tag.Title == "Größe und Gefühl" && tags.Tag.Performers.Single() == "Prüfkünstler"
                && tags.Tag.Genres.Single() == "Rock" && tags.Tag.Year == 1995 && tags.Tag.Pictures.Single().Data.Data.SequenceEqual(cover)
                && TagLib.Id3v2.UserTextInformationFrame.Get(id3, "FREMDES_FELD", false).Text.Single() == "Andere Angaben unverändert",
                "Ramp-Tag: fremde Tags, großes Cover und ID3-Version bleiben erhalten");
        }
        Check(SharedAudioMetadata.Read(prepared, Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(prepared)))) is null,
            "Ramp-Transport: großes Cover überschreitet tatsächlich den bisherigen 64-KiB-Hüllenweg und braucht gezielten Abgleich");
        string preparedHash = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(prepared)));
        RampTagCodec.WritePreparedCopy(prepared, payload, audioHash);
        Check(Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(prepared))) == preparedHash, "Ramp-Tag: identische Revision schreibt keine neue Dateifassung");
        Check(Rejected(() => RampTagCodec.WritePreparedCopy(prepared, payload with { RampMs = 2000 }, audioHash)), "Ramp-Tag: abweichender Inhalt derselben Revision erzeugt einen Konflikt");
        var corrected = payload with { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", Revision = 2 };
        RampTagCodec.WritePreparedCopy(prepared, corrected, audioHash);
        Check(Rejected(() => RampTagCodec.WritePreparedCopy(prepared, payload with { Revision = 3 }, audioHash)), "Ramp-Tag: automatische Neuanalyse überschreibt keine manuelle Korrektur");
        Check(Rejected(() => RampTagCodec.Read(prepared, new string('f', 64))), "Ramp-Tag: gleiche Titelbezeichnung ersetzt niemals die Bindung an konkrete Audiodaten");
    }
}
