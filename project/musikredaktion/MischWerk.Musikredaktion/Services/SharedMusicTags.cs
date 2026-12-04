using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;

namespace MischWerk.Musikredaktion.Services;

public sealed record SharedTagValues(string? Title = null, string? Artist = null, string[]? Genres = null, int? Year = null, bool? MetadataReviewed = null);
public sealed record SharedMusicTags(int Schema, string Scope, string CatalogId, string AudioHashAlgorithm, string AudioSha256, int Revision, SharedTagValues Values)
{
    static readonly JsonSerializerOptions Options = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull, UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };
    internal string Serialize() => JsonSerializer.Serialize(this, Options);
    internal static SharedMusicTags Parse(string json)
    {
        try
        {
            if (Encoding.UTF8.GetByteCount(json) > 16384) throw new InvalidDataException("Die gemeinsamen Tagangaben sind zu groß.");
            var value = JsonSerializer.Deserialize<SharedMusicTags>(json, Options) ?? throw new InvalidDataException("Die gemeinsamen Tagangaben fehlen.");
            if (value.Schema != 1 || value.Scope != "shared" || value.CatalogId is not { Length: >= 1 and <= 128 }
                || !value.CatalogId.All(character => char.IsAsciiLetterOrDigit(character) || character is '_' or '-')
                || value.AudioHashAlgorithm != RampMetadataFormat.HashAlgorithm || value.AudioSha256 is not { Length: 64 }
                || !value.AudioSha256.All(character => character is >= '0' and <= '9' or >= 'a' and <= 'f') || value.Revision < 1 || value.Values is null
                || value.Values.Title?.Length > 4096 || value.Values.Artist?.Length > 4096 || value.Values.Year is < 0 or > 9999
                || value.Values.Genres is { } genres && genres.Any(genre => !GenreEnrichment.IsValidGenre(genre))
                || value.Values == new SharedTagValues()) throw new InvalidDataException("Die gemeinsamen Tagangaben sind ungültig.");
            return value;
        }
        catch (JsonException) { throw new InvalidDataException("Die gemeinsamen Tagangaben sind nicht lesbar."); }
    }
    internal bool Matches(SharedTagValues local) => (Values.Title is null || Values.Title == local.Title)
        && (Values.Artist is null || Values.Artist == local.Artist) && (Values.Genres is null || local.Genres is not null && Values.Genres.SequenceEqual(local.Genres))
        && (Values.Year is null || Values.Year == local.Year) && (local.MetadataReviewed is null || Values.MetadataReviewed is null || Values.MetadataReviewed == local.MetadataReviewed);
}

internal static class SharedMusicTagCodec
{
    internal static (SharedTagValues Values, string OtherHash) Read(string path, string hash)
    {
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
        var names = MusicFileAccess.ReadSharedTags(path);
        var values = new SharedTagValues(names.Title, names.Artist, GenreTagCodec.Read(file, path), checked((int)Math.Min(file.Tag.Year, 9999)),
            ProcessingCache.Current.Find(hash)?.MetadataReviewed);
        List<string> other = [];
        if (file.GetTag(TagLib.TagTypes.Id3v2, false) is TagLib.Id3v2.Tag id3)
        {
            foreach (var frame in id3.GetFrames())
            {
                if (new[] { "TIT2", "TPE1", "TCON", "TDRC", "TYER", "TDAT", "TIME" }.Contains(frame.FrameId.ToString())) continue;
                if (frame is TagLib.Id3v2.UserTextInformationFrame text && text.Description == RampMetadataFormat.TagDescription) continue;
                other.Add(Convert.ToBase64String(frame.Render(id3.Version).Data));
            }
        }
        if (file.GetTag(TagLib.TagTypes.Id3v1, false) is TagLib.Id3v1.Tag id1)
            other.Add(JsonSerializer.Serialize(new { id1.Album, id1.Comment, id1.Track }));
        if (file.GetTag(TagLib.TagTypes.Ape, false) is TagLib.Ape.Tag ape)
            foreach (var item in ape)
                if (!new[] { "TITLE", "ARTIST", "GENRE", "YEAR" }.Contains(item.ToUpperInvariant())) other.Add(Convert.ToBase64String(ape.GetItem(item).Render().Data));
        string fingerprint = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n", other.Order(StringComparer.Ordinal))))).ToLowerInvariant();
        return (values, fingerprint);
    }
    internal static void ApplyPreparedCopy(string path, SharedMusicTags patch, string audioHash)
    {
        if (patch.AudioSha256 != audioHash || SharedAudioMetadata.AudioIdentity(path, CancellationToken.None, true) != audioHash)
            throw new InvalidDataException("Die gemeinsamen Tags gehören zu einer anderen Audiospur.");
        using (var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average))
        {
            var values = patch.Values;
            string[] genres = values.Genres ?? GenreTagCodec.Read(file, path);
            file.GetTag(TagLib.TagTypes.Id3v2, true);
            if (values.Title is not null) file.Tag.Title = values.Title;
            if (values.Artist is not null) file.Tag.Performers = [values.Artist];
            GenreTagCodec.Write(file, genres);
            if (values.Year is { } year) file.Tag.Year = (uint)year;
            file.Save();
        }
        if (SharedAudioMetadata.AudioIdentity(path, CancellationToken.None, true) != audioHash)
            throw new InvalidDataException("Die vorbereiteten Tags haben die Audiospur unerwartet verändert.");
    }
    internal static void RememberValues(string path, string hash, SharedTagValues values)
    {
        var prior = ProcessingCache.Current.Find(hash);
        if (prior is null)
        {
            var track = Cleaner.Read(path);
            prior = ProcessingStamp.From(track, hash, false) with { CleanRevision = 0 };
        }
        bool namesChanged = values.Title is not null && values.Title != prior.Title || values.Artist is not null && values.Artist != prior.Artist;
        ProcessingCache.Current.Remember(prior with { Title = values.Title ?? prior.Title, Artist = values.Artist ?? prior.Artist,
            Genres = values.Genres ?? prior.Genres, ReleaseYear = values.Year is { } year ? year == 0 ? null : year : prior.ReleaseYear,
            ReleaseYearConfirmed = values.Year is { } selectedYear ? selectedYear > 0 : prior.ReleaseYearConfirmed,
            ReleaseYearSource = values.Year is not null ? "Gemeinsame Musikdaten" : prior.ReleaseYearSource,
            MetadataReviewed = values.MetadataReviewed ?? prior.MetadataReviewed,
            ConfirmedRecording = namesChanged ? null : prior.ConfirmedRecording });
    }
}
