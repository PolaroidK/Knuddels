using System.Security.Cryptography;

namespace Aufbereitung.Audio;

public sealed record FrameStats(int Count, int Minimum, int Maximum, string PayloadHash)
{
    public long ForeignBytes { get; init; }
    public int InvalidCrc { get; init; }
    public string[] Warnings { get; init; } = [];
}

public static class Mp3Frames
{
    static readonly int[] Rates = [44100, 48000, 32000];
    static readonly int[] High = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
    static readonly int[] Low = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
    static long AudioStart(FileStream file)
    {
        long start = 0;
        var head = new byte[10];
        // Manche vorhandenen Dateien besitzen mehrere aufeinanderfolgende
        // ID3-Hüllen. Keine davon gehört zur MPEG-Audiospur.
        while (file.Length - start >= head.Length)
        {
            file.Position = start; file.ReadExactly(head);
            if (!head.AsSpan(0, 3).SequenceEqual("ID3"u8)) break;
            if (head.Skip(6).Any(x => x >= 128)) throw new InvalidDataException("Ungültiger ID3-Kopf.");
            long size = 10L + (head[6] << 21) + (head[7] << 14) + (head[8] << 7) + head[9]
                + (head[3] == 4 && (head[5] & 16) != 0 ? 10 : 0);
            if (size > file.Length - start) throw new InvalidDataException("Der ID3-Tag endet außerhalb der MP3-Datei.");
            start += size;
        }
        return start;
    }
    static string ReadAscii(FileStream file, long position, int length)
    {
        var bytes = new byte[length]; file.Position = position; file.ReadExactly(bytes); return System.Text.Encoding.ASCII.GetString(bytes);
    }
    static long AudioEnd(FileStream file, long start)
    {
        long end = file.Length;
        bool removed;
        do
        {
            removed = false;
            if (end - start >= 128 && ReadAscii(file, end - 128, 3) == "TAG")
            {
                end -= 128; removed = true;
                if (end - start >= 227 && ReadAscii(file, end - 227, 4) == "TAG+") end -= 227;
            }
            if (end - start >= 32 && ReadAscii(file, end - 32, 8) == "APETAGEX")
            {
                var footer = new byte[32]; file.Position = end - 32; file.ReadExactly(footer);
                uint tagSize = (uint)(footer[12] | footer[13] << 8 | footer[14] << 16 | footer[15] << 24);
                uint flags = (uint)(footer[20] | footer[21] << 8 | footer[22] << 16 | footer[23] << 24);
                long total = tagSize + ((flags & 0x80000000) != 0 ? 32 : 0);
                if (tagSize < 32 || total > end - start) throw new InvalidDataException("Ungültige APE-Tag-Grenze.");
                end -= total; removed = true;
            }
            // ID3v2.4 darf mit Footer auch hinter der Audiospur stehen.
            // Geänderte Endtags sind Metadaten, keine veränderten MPEG-Daten.
            if (end - start >= 20 && ReadAscii(file, end - 10, 3) == "3DI")
            {
                var footer = new byte[10]; file.Position = end - 10; file.ReadExactly(footer);
                if (footer[3] != 4 || (footer[5] & 16) == 0 || footer.AsSpan(6).IndexOfAnyInRange((byte)128, byte.MaxValue) >= 0)
                    throw new InvalidDataException("Ungültiger ID3-Endtag.");
                long size = 20L + (footer[6] << 21) + (footer[7] << 14) + (footer[8] << 7) + footer[9];
                if (size > end - start) throw new InvalidDataException("Der ID3-Endtag beginnt außerhalb der MP3-Daten.");
                var header = new byte[10]; file.Position = end - size; file.ReadExactly(header);
                if (!header.AsSpan(0, 3).SequenceEqual("ID3"u8) || !header.AsSpan(3).SequenceEqual(footer.AsSpan(3)))
                    throw new InvalidDataException("Kopf und Footer des ID3-Endtags stimmen nicht überein.");
                end -= size; removed = true;
            }
        } while (removed);
        return end;
    }
    public static (long Start, long End) AudioBounds(FileStream file)
    {
        long start = AudioStart(file); return (start, AudioEnd(file, start));
    }

    // Bei der Suche müssen zwei aufeinanderfolgende Frames plausibel sein.
    // Außerhalb vollständiger Frames wird niemals auch nur ein Byte geändert.
    static long FindFrame(FileStream file, long from, long end, bool afterFrame, CancellationToken token)
    {
        if (afterFrame && from + 4 <= end)
        {
            token.ThrowIfCancellationRequested(); var header = new byte[4]; file.Position = from; file.ReadExactly(header);
            try { if (from + Geometry(header).Size <= end) return from; }
            catch (InvalidDataException) { }
        }
        var buffer = new byte[65536]; long position = from;
        while (position + 4 <= end)
        {
            token.ThrowIfCancellationRequested(); file.Position = position;
            int read = file.Read(buffer, 0, (int)Math.Min(buffer.Length, end - position));
            for (int i = 0; i <= read - 4; i++)
            {
                if (buffer[i] != 255 || (buffer[i + 1] & 224) != 224) continue;
                try
                {
                    var info = Geometry(buffer.AsSpan(i, 4).ToArray()); long candidate = position + i;
                    if (candidate + info.Size > end) continue;
                    if (afterFrame && candidate == from || candidate + info.Size == end) return candidate;
                    if (candidate + info.Size + 4 > end) continue;
                    file.Position = candidate + info.Size;
                    var next = new byte[4]; file.ReadExactly(next); var shape = Geometry(next);
                    if (candidate + info.Size + shape.Size <= end && shape.Version == info.Version && shape.Channels == info.Channels)
                        return candidate;
                }
                catch (InvalidDataException) { }
            }
            if (read < 4) break;
            position += read - 3;
        }
        return end;
    }

    static void CopyRangeHash(FileStream source, long position, long count, IncrementalHash hash, CancellationToken token)
    {
        var bytes = new byte[65536]; source.Position = position;
        while (count > 0)
        {
            token.ThrowIfCancellationRequested(); int read = source.Read(bytes, 0, (int)Math.Min(count, bytes.Length));
            if (read == 0) throw new EndOfStreamException(); hash.AppendData(bytes.AsSpan(0, read)); count -= read;
        }
    }

    static void CompareRange(FileStream original, long from, FileStream output, long to, long count, CancellationToken token)
    {
        var before = new byte[65536]; var after = new byte[65536]; original.Position = from; output.Position = to;
        while (count > 0)
        {
            token.ThrowIfCancellationRequested(); int read = (int)Math.Min(before.Length, count);
            original.ReadExactly(before.AsSpan(0, read)); output.ReadExactly(after.AsSpan(0, read));
            if (!before.AsSpan(0, read).SequenceEqual(after.AsSpan(0, read)))
                throw new InvalidDataException("MP3-Nutzdaten oder Fremddaten wurden unerwartet verändert. Original bleibt erhalten.");
            count -= read;
        }
    }

    static (int Version, int Channels, bool Crc, int Size, int SideStart, int SideLength, int GainStart) Geometry(byte[] header)
    {
        if (header[0] != 255 || (header[1] & 224) != 224) throw new InvalidDataException("Die MP3 enthält Daten außerhalb der unterstützten Frame-Struktur.");
        int version = (header[1] >> 3) & 3, layer = (header[1] >> 1) & 3, bitrate = header[2] >> 4, rate = (header[2] >> 2) & 3;
        if (version == 1 || layer != 1 || bitrate is 0 or 15 || rate == 3) throw new InvalidDataException("Diese MPEG-Variante wird für verlustfreien Gain nicht unterstützt.");
        int channels = (header[3] >> 6) == 3 ? 1 : 2, samplerate = Rates[rate] / (version == 3 ? 1 : version == 2 ? 2 : 4);
        int size = (version == 3 ? 144000 : 72000) * (version == 3 ? High[bitrate] : Low[bitrate]) / samplerate + ((header[2] >> 1) & 1);
        bool crc = (header[1] & 1) == 0;
        int sideStart = crc ? 6 : 4, sideLength = version == 3 ? (channels == 1 ? 17 : 32) : (channels == 1 ? 9 : 17);
        int gainStart = sideStart * 8 + (version == 3 ? 9 + (channels == 1 ? 5 : 3) + channels * 4 : 8 + (channels == 1 ? 1 : 2));
        if (size < sideStart + sideLength) throw new InvalidDataException("Beschädigter MP3-Frame.");
        return (version, channels, crc, size, sideStart, sideLength, gainStart);
    }
    static byte[] ReadFrame(FileStream file, long position, long end, out (int Version, int Channels, bool Crc, int Size, int SideStart, int SideLength, int GainStart) info)
    {
        var header = new byte[4]; file.Position = position;
        if (file.Read(header) != header.Length) throw new InvalidDataException("Unvollständiger MP3-Frame.");
        try { info = Geometry(header); }
        catch (InvalidDataException ex) { throw new InvalidDataException($"Ungültiger MP3-Frame bei Byte {position}.", ex); }
        if (position + info.Size > end) throw new InvalidDataException("Beschädigte oder abgeschnittene MP3-Frames.");
        var data = new byte[info.Size]; Array.Copy(header, data, header.Length); file.ReadExactly(data.AsSpan(header.Length)); return data;
    }
    static int Get(byte[] data, int bit)
    {
        int value = 0; for (int i = 0; i < 8; i++) value = (value << 1) | ((data[(bit+i)/8] >> (7-(bit+i)%8)) & 1); return value;
    }
    static void Set(byte[] data, int bit, int value)
    {
        for (int i = 0; i < 8; i++)
        { int index = (bit+i)/8, mask = 1 << (7-(bit+i)%8); data[index] = (byte)((data[index] & ~mask) | (((value >> (7-i)) & 1) != 0 ? mask : 0)); }
    }
    static void Crc(byte[] data, int headerLength)
    {
        int crc = 0xffff;
        void Add(byte value) { for (int bit=7; bit>=0; bit--) { bool xor = ((crc >> 15) & 1) != ((value >> bit) & 1); crc = (crc << 1) & 0xffff; if (xor) crc ^= 0x8005; } }
        Add(data[2]); Add(data[3]); for (int i=6;i<headerLength;i++) Add(data[i]);
        data[4] = (byte)(crc >> 8); data[5] = (byte)crc;
    }
    static void AllowBits(byte[] mask, int bit, int count)
    {
        for (int i = 0; i < count; i++) mask[(bit + i) / 8] |= (byte)(1 << (7 - (bit + i) % 8));
    }
    public static void VerifyTransformation(string originalPath, string outputPath, int gainSteps, CancellationToken token = default)
    {
        using var original = new FileStream(originalPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        using var output = new FileStream(outputPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        long originalStart = AudioStart(original), outputStart = AudioStart(output);
        long originalEnd = AudioEnd(original, originalStart), outputEnd = AudioEnd(output, outputStart);
        if (originalEnd - originalStart != outputEnd - outputStart)
            throw new InvalidDataException("Die Länge der MP3-Nutzdaten einschließlich Fremddaten hat sich verändert.");
        if (gainSteps == 0)
        {
            CompareRange(original, originalStart, output, outputStart, originalEnd - originalStart, token); return;
        }
        long position = originalStart; int frames = 0;
        while (position < originalEnd)
        {
            token.ThrowIfCancellationRequested();
            long next = FindFrame(original, position, originalEnd, frames > 0, token);
            CompareRange(original, position, output, outputStart + position - originalStart, next - position, token);
            if (next == originalEnd) break;
            byte[] before = ReadFrame(original, next, originalEnd, out var info);
            long outputPosition = outputStart + next - originalStart;
            byte[] after = ReadFrame(output, outputPosition, outputEnd, out var outputInfo);
            if (info.Size != outputInfo.Size || !before.AsSpan(0, 4).SequenceEqual(after.AsSpan(0, 4)))
                throw new InvalidDataException("Die MP3-Framefolge hat sich beim Schreiben verändert.");
            var allowed = new byte[before.Length]; bool changed = false;
            for (int part = 0; part < info.Channels * (info.Version == 3 ? 2 : 1); part++)
            {
                int bit = info.GainStart + 21 + part * (info.Version == 3 ? 59 : 63);
                int value = Get(before, bit), expected = value > 0 ? Math.Clamp(value + gainSteps, 0, 255) : value;
                if (Get(after, bit) != expected) throw new InvalidDataException("Ein MP3-Pegelwert entspricht nicht der geplanten Gain-Stufe.");
                AllowBits(allowed, bit, 8); changed |= value != expected;
            }
            if (info.Crc && changed)
            {
                allowed[4] = allowed[5] = 255;
                var expected = (byte[])after.Clone(); Crc(expected, info.SideStart + info.SideLength);
                if (expected[4] != after[4] || expected[5] != after[5]) throw new InvalidDataException("Die neue MPEG-Prüfsumme ist ungültig.");
            }
            for (int i = 0; i < before.Length; i++)
                if (((before[i] ^ after[i]) & ~allowed[i]) != 0)
                    throw new InvalidDataException("Neben den geplanten Gain-Pegelbits wurden weitere MP3-Nutzdaten verändert.");
            frames++; position = next + info.Size;
        }
        if (frames == 0) throw new InvalidDataException("Keine vollständigen MP3-Frames für Gain gefunden.");
    }
    public static FrameStats Visit(string path, int steps = 0, bool write = false, CancellationToken token = default)
    {
        using var file = new FileStream(path, FileMode.Open, write ? FileAccess.ReadWrite : FileAccess.Read, FileShare.Read);
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        long start = AudioStart(file), end = AudioEnd(file, start);
        long position = start, foreign = 0; int count = 0, min = 255, max = 0, invalidCrc = 0;
        while (position < end)
        {
            token.ThrowIfCancellationRequested(); long next = FindFrame(file, position, end, count > 0, token);
            if (next > position) { CopyRangeHash(file, position, next - position, hash, token); foreign += next - position; }
            if (next == end) break;
            byte[] data = ReadFrame(file, next, end, out var info);
            var fingerprint = (byte[])data.Clone(); bool changed = false;
            if (info.Crc)
            {
                var expected = (byte[])data.Clone(); Crc(expected, info.SideStart + info.SideLength);
                if (expected[4] != data[4] || expected[5] != data[5]) invalidCrc++;
            }
            for (int part = 0; part < info.Channels * (info.Version == 3 ? 2 : 1); part++)
            {
                int bit = info.GainStart + 21 + part * (info.Version == 3 ? 59 : 63), value = Get(data, bit);
                if (value > 0) { min = Math.Min(min, value); max = Math.Max(max, value); }
                Set(fingerprint, bit, 0);
                if (write && steps != 0 && value > 0)
                {
                    int adjusted = Math.Clamp(value + steps, 0, 255);
                    if (adjusted != value) { Set(data, bit, adjusted); changed = true; }
                }
            }
            if (info.Crc) { fingerprint[4] = fingerprint[5] = 0; if (changed) Crc(data, info.SideStart + info.SideLength); }
            hash.AppendData(fingerprint);
            if (changed) { file.Position = next; file.Write(data); }
            position = next + info.Size; count++;
        }
        if (count == 0) throw new InvalidDataException("Keine vollständigen MP3-Frames gefunden.");
        if (write) file.Flush(true);
        var warnings = new List<string>();
        if (foreign > 0) warnings.Add($"{foreign} Byte Fremddaten oder unvollständige Randframes unverändert erhalten.");
        if (invalidCrc > 0) warnings.Add($"{invalidCrc} ungültige MPEG-Prüfsummen gemeldet; nur nötige Gain-Prüfsummen neu berechnet.");
        return new(count, min, max, Convert.ToHexString(hash.GetHashAndReset()))
        { ForeignBytes = foreign, InvalidCrc = invalidCrc, Warnings = warnings.ToArray() };
    }
}
