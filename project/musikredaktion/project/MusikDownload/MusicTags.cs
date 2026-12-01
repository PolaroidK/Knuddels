using System.Text.Json;

namespace MischWerk.MusikDownload;

public static class MusicTags
{
    public static IReadOnlyList<string> EncodingArguments(MusicMetadata music)
    {
        var args = new List<string> { "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact", "-id3v2_version", "3", "-write_id3v1", "0", "-metadata", "title=" + music.Title };
        if (!string.IsNullOrWhiteSpace(music.Artist)) args.AddRange(["-metadata", "artist=" + music.Artist]);
        if (!string.IsNullOrWhiteSpace(music.Genre)) args.AddRange(["-metadata", "genre=" + music.Genre]);
        return args;
    }
    public static void WriteGenres(string path, MusicMetadata music)
    {
        if (music.GenreValues.Length == 0) return;
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.None);
        Aufbereitung.GenreTagCodec.Write(file, music.GenreValues); file.Save();
    }
    public static void Validate(JsonElement format, MusicMetadata expected, string path)
    {
        var allowed = new Dictionary<string, string>(StringComparer.Ordinal) { ["title"] = expected.Title };
        if (!string.IsNullOrWhiteSpace(expected.Artist)) allowed["artist"] = expected.Artist;
        if (!string.IsNullOrWhiteSpace(expected.Genre)) allowed["genre"] = expected.Genre;
        if (!format.TryGetProperty("tags", out var tags) || tags.ValueKind != JsonValueKind.Object) throw new DownloadException("Die MP3 enthält keine geprüften Musik-Tags.");
        var actual = tags.EnumerateObject().ToArray();
        if (actual.Length != allowed.Count || actual.Any(tag => tag.Value.ValueKind != JsonValueKind.String || !allowed.TryGetValue(tag.Name, out var value) || tag.Name != "genre" && tag.Value.GetString() != value))
            throw new DownloadException("Die MP3 enthält zusätzliche oder abweichende Tags. Zulässig sind ausschließlich Titel, Interpret und Genre.");
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.None);
        if (!Aufbereitung.GenreTagCodec.Read(file, path).SequenceEqual(expected.GenreValues))
            throw new DownloadException("Die MP3 enthält abweichende Genreangaben.");
    }
}
