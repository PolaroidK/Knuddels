using System.IO;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;
using TagLib.Id3v2;

namespace MischWerk.Musikredaktion.Services;

// Nur der eigene strukturierte Frame wird geändert. Der Aufrufer arbeitet auf
// einer vorbereiteten Kopie und übernimmt Dateisperre, Revision und Austausch.
internal static class RampTagCodec
{
    // Lokale Bearbeitungszähler und gemeinsame Revisionen sind unabhängig.
    // Nach Bestätigung zählt der fachliche Inhalt, nicht seine Transporthülle.
    internal static bool SameContent(RampMetadata left, RampMetadata? right) => right is not null
        && left with { Scope = right.Scope, CatalogId = right.CatalogId, Revision = right.Revision, UpdatedUtc = right.UpdatedUtc } == right;

    internal static RampMetadata? Read(string path, string expectedAudioSha256, bool ignoreStale = false)
    {
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
        if (file.GetTag(TagLib.TagTypes.Id3v2, false) is not Tag tag) return null;
        var frames = tag.GetFrames<UserTextInformationFrame>().Where(frame => frame.Description == RampMetadataFormat.TagDescription).ToArray();
        if (frames.Length == 0) return null;
        if (frames.Length != 1 || frames[0].Text.Length != 1) throw new InvalidDataException("Die MP3 enthält widersprüchliche Ramp-Tags.");
        var result = RampMetadataFormat.Parse(frames[0].Text[0]);
        if (result.AudioSha256 != expectedAudioSha256)
        {
            if (ignoreStale) return null;
            throw new InvalidDataException("Die Ramp gehört zu einer anderen oder veränderten Audiospur.");
        }
        return result;
    }

    internal static void WritePreparedCopy(string path, RampMetadata value, string expectedAudioSha256)
    {
        RampMetadataFormat.Validate(value);
        if (value.AudioSha256 != expectedAudioSha256 || SharedAudioMetadata.AudioIdentity(path, CancellationToken.None, true) != expectedAudioSha256)
            throw new InvalidDataException("Die vorbereitete Datei besitzt eine andere Audiospur.");
        using (var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average))
        {
            string[] genres = GenreTagCodec.Read(file, path);
            var tag = (Tag)file.GetTag(TagLib.TagTypes.Id3v2, true);
            var prior = tag.GetFrames<UserTextInformationFrame>().Where(frame => frame.Description == RampMetadataFormat.TagDescription).ToArray();
            if (prior.Length > 1) throw new InvalidDataException("Widersprüchliche Ramp-Tags werden nicht automatisch überschrieben.");
            if (prior.Length == 1)
            {
                if (prior[0].Text.Length != 1) throw new InvalidDataException("Der vorhandene Ramp-Tag ist widersprüchlich.");
                var previous = RampMetadataFormat.Parse(prior[0].Text[0]);
                if (previous.AudioSha256 == value.AudioSha256)
                {
                    if (RampMetadataFormat.Serialize(previous) == RampMetadataFormat.Serialize(value)) return;
                    if (previous.Origin == "manual" && value.Origin == "automatic") throw new InvalidDataException("Automatische Analyse überschreibt keine manuelle Ramp-Korrektur.");
                    if (previous.Scope == value.Scope && previous.CatalogId == value.CatalogId && value.Revision <= previous.Revision)
                        throw new InvalidDataException("Eine ältere oder widersprüchliche Ramp-Revision wird nicht übernommen.");
                }
            }
            var frame = prior.SingleOrDefault() ?? UserTextInformationFrame.Get(tag, RampMetadataFormat.TagDescription, true);
            frame.Text = [RampMetadataFormat.Serialize(value)];
            GenreTagCodec.Write(file, genres); file.Save();
        }
        if (SharedAudioMetadata.AudioIdentity(path, CancellationToken.None, true) != expectedAudioSha256)
            throw new InvalidDataException("Der Ramp-Tag hat die Audiospur unerwartet verändert; die vorbereitete Kopie darf nicht übernommen werden.");
    }

    internal static bool HasOwnFrame(string path)
    {
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
        return file.GetTag(TagLib.TagTypes.Id3v2, false) is Tag tag
            && tag.GetFrames<UserTextInformationFrame>().Any(frame => frame.Description == RampMetadataFormat.TagDescription);
    }
    internal static void RemoveFromPreparedCopy(string path)
    {
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
        if (file.GetTag(TagLib.TagTypes.Id3v2, false) is not Tag tag) return;
        var frames = tag.GetFrames<UserTextInformationFrame>().Where(frame => frame.Description == RampMetadataFormat.TagDescription).ToArray();
        foreach (var frame in frames) tag.RemoveFrame(frame);
        if (frames.Length > 0) { GenreTagCodec.Write(file, GenreTagCodec.Read(file, path)); file.Save(); }
    }
}
