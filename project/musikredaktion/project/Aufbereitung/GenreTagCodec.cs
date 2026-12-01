using System.Buffers.Binary;
using System.Text;

namespace Aufbereitung;

// Die allgemeine TagLib-Genre-Eigenschaft zerlegt ältere TCON-Texte an '/'.
// Hier bleiben Satzzeichen innerhalb freier Bezeichnungen erhalten.
public static class GenreTagCodec
{
    public static string[] Read(TagLib.File file, string path)
    {
        if (file.GetTag(TagLib.TagTypes.Id3v2, false) is not TagLib.Id3v2.Tag tag)
            return GenreEnrichment.Normalize(file.Tag.Genres);
        using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        Span<byte> header = stackalloc byte[10]; input.ReadExactly(header);
        if (!header[..3].SequenceEqual("ID3"u8)) return GenreEnrichment.Normalize(file.Tag.Genres);
        if (header[3] is < 2 or > 4) throw new InvalidDataException("Die Genre-Tagversion ist ungültig.");
        int size = Synchsafe(header[6..]);
        if (size < 0 || size > 16 * 1024 * 1024 || size > input.Length - 10) throw new InvalidDataException("Die Genre-Taggröße ist ungültig.");
        byte[] body = new byte[size]; input.ReadExactly(body);
        byte version = header[3], flags = header[5];
        if (version == 2 && (flags & 0x40) != 0) throw new InvalidDataException("Komprimierte alte Genre-Tags können nicht verlustfrei gelesen werden.");
        if (version < 4 && (flags & 0x80) != 0) body = Unsynchronize(body);
        int index = 0;
        if (version >= 3 && (flags & 0x40) != 0)
        {
            if (body.Length < 4) throw new InvalidDataException("Der erweiterte Genre-Tagkopf ist abgeschnitten.");
            index = version == 4 ? Synchsafe(body.AsSpan(0, 4)) : checked(4 + BinaryPrimitives.ReadInt32BigEndian(body));
            if (index < 4 || index > body.Length) throw new InvalidDataException("Der erweiterte Genre-Tagkopf ist ungültig.");
        }
        List<string> genres = [];
        int headerLength = version == 2 ? 6 : 10;
        while (index + headerLength <= body.Length && body[index] != 0)
        {
            string id = Encoding.ASCII.GetString(body, index, version == 2 ? 3 : 4);
            int length = version == 2 ? body[index + 3] << 16 | body[index + 4] << 8 | body[index + 5]
                : version == 4 ? Synchsafe(body.AsSpan(index + 4, 4)) : BinaryPrimitives.ReadInt32BigEndian(body.AsSpan(index + 4, 4));
            if (length < 0 || length > body.Length - index - headerLength) throw new InvalidDataException("Ein Genre-Tagrahmen ist abgeschnitten.");
            if (id is "TCON" or "TCO")
            {
                byte[] payload = body.AsSpan(index + headerLength, length).ToArray();
                byte format = version == 2 ? (byte)0 : body[index + 9];
                if (version == 3 && (format & 0xe0) != 0 || version == 4 && (format & 0x4c) != 0)
                    throw new InvalidDataException("Der Genre-Tag besitzt nicht unterstützte Kompressions- oder Verschlüsselungsflags.");
                if (version == 4 && ((flags & 0x80) != 0 || (format & 0x02) != 0)) payload = Unsynchronize(payload);
                if (version == 4 && (format & 0x01) != 0) payload = payload.Length >= 4 ? payload[4..] : [];
                if (payload.Length > 1)
                {
                    Encoding encoding = payload[0] switch { 0 => Encoding.Latin1, 1 => payload.Length > 2 && payload[1] == 0xfe && payload[2] == 0xff
                        ? Encoding.BigEndianUnicode : Encoding.Unicode, 2 => Encoding.BigEndianUnicode, 3 => Encoding.UTF8,
                        _ => throw new InvalidDataException("Die Genre-Zeichenkodierung ist ungültig.") };
                    string value = encoding.GetString(payload, 1, payload.Length - 1).Trim('\uFEFF', '\0');
                    // ID3v2.4 trennt echte Mehrfachwerte durch NUL. Die ältere
                    // Semikolon-Darstellung bleibt lesbar; '/' ist kein Trenner.
                    genres.AddRange(value.Split(version < 4 ? [';', '\0'] : ['\0'], StringSplitOptions.RemoveEmptyEntries)
                        .Select(part => part.Trim('\uFEFF')));
                }
            }
            index += headerLength + length;
        }
        // ID3v2.4 erlaubt statt des Namens die Nummer der alten ID3v1-Genreliste.
        if (version == 4)
            return GenreEnrichment.Normalize(genres.Select(value => value.Length > 0 && value.All(char.IsAsciiDigit)
                ? TagLib.Genres.IndexToAudio(value) ?? value : value));
        if (genres.Count == 1 && (genres[0].All(char.IsAsciiDigit)
            || System.Text.RegularExpressions.Regex.IsMatch(genres[0], @"^\(\d+\)")))
            return GenreEnrichment.Normalize(file.Tag.Genres);
        return GenreEnrichment.Normalize(genres);
    }

    public static void Write(TagLib.File file, string[] values)
    {
        if (values.Any(value => !GenreEnrichment.IsValidGenre(value))) throw new InvalidDataException("Eine Genrebezeichnung ist leer, zu lang oder enthält Steuerzeichen.");
        var tag = (TagLib.Id3v2.Tag)file.GetTag(TagLib.TagTypes.Id3v2, true);
        if (tag.Version < 4 && (values.Length > 1 || values.Any(value => value.IndexOfAny(['/', ';']) >= 0))) tag.Version = 4;
        // Genres stehen als Klartext in der Datei. TagLib ersetzte „House“ oder „Pop“ sonst durch „35“ oder „13“.
        TagLib.Id3v2.Tag.UseNumericGenres = false;
        file.Tag.Genres = values;
    }
    static int Synchsafe(ReadOnlySpan<byte> value) => value.Length != 4 || value.IndexOfAnyInRange((byte)128, byte.MaxValue) >= 0 ? -1
        : value[0] << 21 | value[1] << 14 | value[2] << 7 | value[3];
    static byte[] Unsynchronize(byte[] data)
    {
        using var output = new MemoryStream(data.Length);
        for (int i = 0; i < data.Length; i++) { output.WriteByte(data[i]); if (data[i] == 0xff && i + 1 < data.Length && data[i + 1] == 0) i++; }
        return output.ToArray();
    }
}
