using System.Buffers.Binary;
using System.IO;

namespace MischWerk.Musikredaktion.Services;

// mp3-audiobounds-sha256-v1 ist ein bestehender, gemeinsam verwendeter Vertrag.
// Seine Grenzen bleiben identisch zum veröffentlichten Musikdienst. Verbesserte
// MPEG-Prüfgrenzen in Mp3Frames dürfen diese Kennung nicht still verändern.
internal static class SharedMp3Protocol
{
    internal static (long Start, long End) Bounds(FileStream file)
    {
        long start = 0, end = file.Length;
        if (end <= 0 || end > 5L * 1024 * 1024 * 1024)
            throw new InvalidDataException("Ungültige Audiodateigröße für den gemeinsamen Musikabgleich.");
        if (end >= 10)
        {
            byte[] head = Read(file, 0, 10);
            if (head.AsSpan(0, 3).SequenceEqual("ID3"u8))
            {
                if (head.AsSpan(6).IndexOfAnyInRange((byte)128, byte.MaxValue) >= 0)
                    throw new InvalidDataException("Ungültiger ID3-Kopf.");
                // V1 umfasst genau den ersten ID3-Kopf. Weitere ID3-Blöcke
                // gehören ausschließlich für diese historische Kennung zum Hash.
                start = 10L + (head[6] << 21) + (head[7] << 14) + (head[8] << 7) + head[9]
                    + ((head[5] & 16) != 0 ? 10 : 0);
                if (start > end) throw new InvalidDataException("Ungültige ID3-Grenze.");
            }
        }
        bool removed;
        do
        {
            removed = false;
            if (end - start >= 128 && Read(file, end - 128, 3).AsSpan().SequenceEqual("TAG"u8))
            {
                end -= 128; removed = true;
                if (end - start >= 227 && Read(file, end - 227, 4).AsSpan().SequenceEqual("TAG+"u8)) end -= 227;
            }
            if (end - start >= 32)
            {
                byte[] footer = Read(file, end - 32, 32);
                if (footer.AsSpan(0, 8).SequenceEqual("APETAGEX"u8))
                {
                    uint size = BinaryPrimitives.ReadUInt32LittleEndian(footer.AsSpan(12));
                    uint flags = BinaryPrimitives.ReadUInt32LittleEndian(footer.AsSpan(20));
                    long total = size + ((flags & 0x80000000) != 0 ? 32L : 0);
                    if (size < 32 || total > end - start) throw new InvalidDataException("Ungültige APE-Grenze.");
                    end -= total; removed = true;
                }
            }
        } while (removed);
        if (end <= start) throw new InvalidDataException("Die Datei enthält keine Audiodaten.");
        return (start, end);
    }

    static byte[] Read(FileStream file, long offset, int length)
    {
        byte[] bytes = new byte[length]; file.Position = offset; file.ReadExactly(bytes); return bytes;
    }
}
