using System.Buffers.Binary;
using System.Text;
using Aufbereitung.Audio;

namespace Aufbereitung;

// Nur die Tag-Hülle ersetzen. MPEG, Fremddaten und unvollständige Randframes
// werden kopiert, auch wenn ein Metadatenpaket die Audiospur nicht öffnen kann.
internal static class Mp3Tags
{
    internal sealed record Values(string Title, string Artist, string Genre, int? Year, string[] Frames);
    internal static Values Read(string path)
    {
        using var source = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        byte[] header = new byte[10];
        if (source.Length < 10) return new("", "", "", null, []);
        source.ReadExactly(header);
        if (!header.AsSpan(0, 3).SequenceEqual("ID3"u8) || header[3] is not (3 or 4)) return new("", "", "", null, []);
        int size = Synchsafe(header.AsSpan(6, 4));
        if (size < 0 || size > source.Length - 10 || size > 16 * 1024 * 1024) throw new InvalidDataException("Die ID3-Tag-Größe ist ungültig.");
        byte[] data = new byte[size]; source.ReadExactly(data);
        var values = new Dictionary<string, string>(); var frames = new List<string>();
        for (int index = 0; index + 10 <= data.Length && data[index] != 0;)
        {
            string id = Encoding.ASCII.GetString(data, index, 4);
            int length = header[3] == 4 ? Synchsafe(data.AsSpan(index + 4, 4)) : BinaryPrimitives.ReadInt32BigEndian(data.AsSpan(index + 4, 4));
            if (length < 1 || length > data.Length - index - 10) throw new InvalidDataException("Ein ID3-Tag ist abgeschnitten.");
            frames.Add(id); var text = data.AsSpan(index + 10, length);
            if (id.StartsWith('T'))
            {
                var encoding = text[0] switch { 1 => Encoding.Unicode, 2 => Encoding.BigEndianUnicode, 3 => Encoding.UTF8, _ => Encoding.Latin1 };
                if (text[0] == 1 && text.Length >= 3 && text[1] == 0xfe && text[2] == 0xff) encoding = Encoding.BigEndianUnicode;
                values[id] = encoding.GetString(text[1..]).Trim('\0', '\uFEFF');
            }
            index += 10 + length;
        }
        string year = values.GetValueOrDefault("TYER", values.GetValueOrDefault("TDRC", ""));
        return new(values.GetValueOrDefault("TIT2", ""), values.GetValueOrDefault("TPE1", ""), values.GetValueOrDefault("TCON", ""),
            int.TryParse(year.Length >= 4 ? year[..4] : year, out int number) ? ReleaseYearMetadata.ValidStoredYear(number) : null, frames.ToArray());
    }
    static int Synchsafe(ReadOnlySpan<byte> bytes) => bytes.IndexOfAnyInRange((byte)128, byte.MaxValue) >= 0 ? -1 :
        bytes[0] << 21 | bytes[1] << 14 | bytes[2] << 7 | bytes[3];

    internal static void Write(string sourcePath, string targetPath, Track track)
    {
        File.Copy(sourcePath, targetPath);
        using (var file = TagLib.File.Create(targetPath, "taglib/mp3", TagLib.ReadStyle.None))
        {
            file.GetTag(TagLib.TagTypes.Id3v2, true);
            file.Tag.Title = track.Title.Trim(); file.Tag.Performers = [track.Artist.Trim()];
            GenreTagCodec.Write(file, GenreEnrichment.Normalize(track.Genres));
            file.Tag.Year = (uint)(ReleaseYearMetadata.WritableYear(track) ?? track.UnverifiedTaggedYear ?? 0);
            file.Save();
        }
        if (AudioHash(sourcePath) != AudioHash(targetPath))
            throw new InvalidDataException("Das Schreiben der Metadaten hat unerwartet die Audiospur verändert.");
    }
    internal static string AudioHash(string path)
    {
        using var source = File.OpenRead(path);
        var bounds = Mp3Frames.AudioBounds(source); source.Position = bounds.Start;
        using var hash = System.Security.Cryptography.IncrementalHash.CreateHash(System.Security.Cryptography.HashAlgorithmName.SHA256);
        byte[] buffer = new byte[65536];
        for (long left = bounds.End - bounds.Start; left > 0;)
        {
            int read = source.Read(buffer, 0, (int)Math.Min(left, buffer.Length));
            if (read == 0) throw new EndOfStreamException(); hash.AppendData(buffer.AsSpan(0, read)); left -= read;
        }
        return Convert.ToHexString(hash.GetHashAndReset());
    }
    internal static void Validate(string path, Track track)
    {
        using var file = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.None);
        if (file.Tag.Title != track.Title.Trim() || !file.Tag.Performers.SequenceEqual([track.Artist.Trim()])
            || !GenreTagCodec.Read(file, path).SequenceEqual(GenreEnrichment.Normalize(track.Genres))
            || file.Tag.Year != (uint)(ReleaseYearMetadata.WritableYear(track) ?? track.UnverifiedTaggedYear ?? 0))
            throw new InvalidDataException("Die vier bearbeiteten Tags konnten nicht vollständig bestätigt werden.");
    }
}
