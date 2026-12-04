using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace Aufbereitung;

// Lokaler Auszug der CC0-Monatsdaten von Discogs (Masters): je Interpret und Titel nur
// die mehrheitlichen Genres und Stile. Keine Online-Abfrage, kein Konto, kein Schlüssel.
public sealed class DiscogsIndex
{
    const uint Magic = 0x3149444D; // MDI1
    const int RecordSize = 9;
    readonly byte[] records;
    readonly string[][] combos;
    public string Source { get; }
    public int Count => records.Length / RecordSize;
    DiscogsIndex(byte[] records, string[][] combos, string source) { this.records = records; this.combos = combos; Source = source; }

    public static string TitleKey(string? text)
    {
        string value = Regex.Replace(text ?? "", @"\s*[\(\[][^\)\]]*[\)\]]", "");
        if (value.Trim().Length == 0) value = text ?? "";
        value = Regex.Split(value, @"\s+(?:feat|ft|featuring)\b", RegexOptions.IgnoreCase)[0];
        return Fold(value);
    }
    internal static string Fold(string value)
    {
        var result = new StringBuilder();
        foreach (char c in value.ToLowerInvariant().Replace("ß", "ss").Replace("&", "and").Normalize(NormalizationForm.FormKD))
            if (char.IsLetterOrDigit(c)) result.Append(c);
        return result.ToString();
    }
    // „The Beastie Boys“ und „Beastie Boys“ sind derselbe Interpret.
    public static string[] ArtistKeys(string? artist) => Recognition.Credits(artist ?? "").Prepend(artist ?? "").Select(Fold)
        .SelectMany(key => key.StartsWith("the", StringComparison.Ordinal) && key.Length > 6 ? new[] { key, key[3..] } : key.Length > 3 ? [key, "the" + key] : [key])
        .Where(key => key.Length > 0).Distinct(StringComparer.Ordinal).ToArray();
    static ulong Hash(string title, string artist) =>
        BitConverter.ToUInt64(SHA256.HashData(Encoding.UTF8.GetBytes(artist + "|" + title)), 0) & 0xFFFF_FFFF_FFFFUL;

    public bool Contains(string title, string artist) => Find(title, artist).Any();
    public string[] Genres(string title, string artist) => Find(title, artist).SelectMany(value => value).Distinct(StringComparer.Ordinal).ToArray();
    IEnumerable<string[]> Find(string title, string artist)
    {
        string key = TitleKey(title);
        if (key.Length == 0) yield break;
        foreach (string name in ArtistKeys(artist))
            if (Lookup(Hash(key, name)) is { } combo) yield return combo;
    }
    string[]? Lookup(ulong hash)
    {
        int low = 0, high = Count - 1;
        while (low <= high)
        {
            int middle = (low + high) >>> 1;
            ulong value = 0;
            for (int i = 5; i >= 0; i--) value = value << 8 | records[middle * RecordSize + i];
            if (value == hash)
            {
                int at = middle * RecordSize + 6;
                return combos[records[at] | records[at + 1] << 8 | records[at + 2] << 16];
            }
            if (value < hash) low = middle + 1; else high = middle - 1;
        }
        return null;
    }

    public static DiscogsIndex? TryLoad(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            using var reader = new BinaryReader(new BufferedStream(File.OpenRead(path), 1 << 20), Encoding.UTF8);
            if (reader.ReadUInt32() != Magic) return null;
            string source = reader.ReadString();
            int combinations = reader.ReadInt32();
            if (combinations is < 0 or >= 1 << 24) return null;
            var combos = new string[combinations][];
            for (int i = 0; i < combos.Length; i++)
            {
                combos[i] = new string[reader.ReadByte()];
                for (int j = 0; j < combos[i].Length; j++) combos[i][j] = string.Intern(reader.ReadString());
            }
            int count = reader.ReadInt32();
            if (count is < 0 or > 50_000_000) return null;
            byte[] records = reader.ReadBytes(checked(count * RecordSize));
            return records.Length == count * RecordSize ? new(records, combos, source) : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or OverflowException) { return null; }
    }
    static readonly Lazy<DiscogsIndex?> Shipped = new(() => TryLoad(Path.Combine(AppContext.BaseDirectory, "Genre", "discogs-genres.bin")));
    public static DiscogsIndex? Current => Shipped.Value;

    // Versionierte Fassung des Auszugs: Kopf, Abstände der sortierten Schlüssel und Kombinationen
    // spaltenweise und komprimiert. Entpackt entsteht bytegleich derselbe Auszug.
    public static void Pack(string source, string target)
    {
        byte[] data = File.ReadAllBytes(source);
        int body = BodyStart(data), count = BitConverter.ToInt32(data, body - 4);
        using var output = new BrotliStream(File.Create(target), CompressionLevel.SmallestSize);
        using var writer = new BinaryWriter(output);
        writer.Write(body); writer.Write(data, 0, body);
        ulong previous = 0;
        for (int i = 0; i < count; i++)
        {
            ulong value = Key(data, body + i * RecordSize);
            writer.Write7BitEncodedInt64(checked((long)(value - previous))); previous = value;
        }
        for (int part = 6; part < RecordSize; part++)
            for (int i = 0; i < count; i++) writer.Write(data[body + i * RecordSize + part]);
    }
    public static void Unpack(string source, string target)
    {
        using var input = new BrotliStream(File.OpenRead(source), CompressionMode.Decompress);
        using var reader = new BinaryReader(new BufferedStream(input, 1 << 20));
        int body = reader.ReadInt32();
        if (body is < 12 or > 100_000_000) throw new InvalidDataException("Der Discogs-Auszug ist beschädigt.");
        byte[] head = reader.ReadBytes(body);
        int count = BitConverter.ToInt32(head, body - 4);
        if (head.Length != body || count is < 0 or > 50_000_000 || BodyStart(head) != body) throw new InvalidDataException("Der Discogs-Auszug ist beschädigt.");
        byte[] records = new byte[checked(count * RecordSize)];
        ulong value = 0;
        for (int i = 0; i < count; i++)
        {
            value += (ulong)reader.Read7BitEncodedInt64();
            for (int j = 0; j < 6; j++) records[i * RecordSize + j] = (byte)(value >> (8 * j));
        }
        for (int part = 6; part < RecordSize; part++)
        {
            byte[] column = reader.ReadBytes(count);
            if (column.Length != count) throw new InvalidDataException("Der Discogs-Auszug ist unvollständig.");
            for (int i = 0; i < count; i++) records[i * RecordSize + part] = column[i];
        }
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(target))!);
        using var stream = File.Create(target);
        stream.Write(head); stream.Write(records);
    }
    static ulong Key(byte[] data, int at)
    {
        ulong value = 0;
        for (int i = 5; i >= 0; i--) value = value << 8 | data[at + i];
        return value;
    }
    static int BodyStart(byte[] data)
    {
        using var reader = new BinaryReader(new MemoryStream(data), Encoding.UTF8);
        if (reader.ReadUInt32() != Magic) throw new InvalidDataException("Kein Discogs-Auszug.");
        reader.ReadString();
        int combinations = reader.ReadInt32();
        for (int i = 0; i < combinations; i++) for (int names = reader.ReadByte(); names > 0; names--) reader.ReadString();
        reader.ReadInt32();
        return (int)reader.BaseStream.Position;
    }

    // Erstellt den Auszug aus dem amtlichen Abzug; Betreiber- und Bauwerkzeug.
    public static int Build(string mastersXmlGz, string target, string source)
    {
        var styleIds = new Dictionary<string, ushort>(StringComparer.Ordinal);
        var styleNames = new List<string>();
        var entries = new List<(ulong Hash, int Combo)>(5_000_000);
        var rawCombos = new Dictionary<string, int>(StringComparer.Ordinal);
        var rawList = new List<ushort[]>();
        using (var file = File.OpenRead(mastersXmlGz))
        using (var gzip = new GZipStream(file, CompressionMode.Decompress))
        using (var xml = XmlReader.Create(new BufferedStream(gzip, 1 << 20),
            new XmlReaderSettings { CheckCharacters = false, IgnoreWhitespace = true, DtdProcessing = DtdProcessing.Prohibit }))
        {
            var names = new HashSet<string>(StringComparer.Ordinal);
            var styles = new List<ushort>();
            string title = "", element = "";
            bool videos = false;
            while (xml.Read())
            {
                if (xml.NodeType == XmlNodeType.Element)
                {
                    element = xml.Name;
                    if (element == "master") { names.Clear(); styles.Clear(); title = ""; videos = false; }
                    else if (element == "videos" && !xml.IsEmptyElement) videos = true;
                }
                else if (xml.NodeType == XmlNodeType.Text && !videos)
                {
                    if (element is "name" or "anv") names.Add(Fold(Regex.Replace(xml.Value, @"\s*\(\d+\)$", "")));
                    else if (element == "title") title = xml.Value;
                    else if (element is "genre" or "style")
                    {
                        if (!styleIds.TryGetValue(xml.Value, out ushort id))
                        { id = checked((ushort)styleNames.Count); styleNames.Add(xml.Value); styleIds[xml.Value] = id; }
                        styles.Add(id);
                    }
                }
                else if (xml.NodeType == XmlNodeType.EndElement)
                {
                    if (xml.Name == "videos") videos = false;
                    element = "";
                    if (xml.Name != "master" || styles.Count == 0) continue;
                    var ids = styles.Distinct().Order().ToArray();
                    string comboKey = string.Join(',', ids);
                    if (!rawCombos.TryGetValue(comboKey, out int combo)) { combo = rawList.Count; rawList.Add(ids); rawCombos[comboKey] = combo; }
                    foreach (string key in Regex.Split(title, @"\s+/\s+").Append(title).Select(TitleKey).Where(key => key.Length > 0).Distinct(StringComparer.Ordinal))
                        foreach (string name in names.Where(name => name.Length > 0)) entries.Add((Hash(key, name), combo));
                }
            }
        }
        entries.Sort((a, b) => a.Hash.CompareTo(b.Hash));
        var finalCombos = new Dictionary<string, int>(StringComparer.Ordinal);
        var finalList = new List<ushort[]>();
        var output = new List<(ulong Hash, int Combo)>(entries.Count);
        for (int start = 0; start < entries.Count;)
        {
            int end = start;
            var counts = new Dictionary<ushort, int>();
            while (end < entries.Count && entries[end].Hash == entries[start].Hash)
                foreach (ushort id in rawList[entries[end++].Combo]) counts[id] = counts.GetValueOrDefault(id) + 1;
            double needed = Math.Max(1, (end - start) * .3);
            var ids = counts.Where(pair => pair.Value >= needed).Select(pair => pair.Key).Order().ToArray();
            string key = string.Join(',', ids);
            if (!finalCombos.TryGetValue(key, out int combo)) { combo = finalList.Count; finalList.Add(ids); finalCombos[key] = combo; }
            output.Add((entries[start].Hash, combo));
            start = end;
        }
        if (finalList.Count >= 1 << 24) throw new InvalidDataException("Zu viele Genre-Kombinationen.");
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(target))!);
        using var writer = new BinaryWriter(new BufferedStream(File.Create(target), 1 << 20), Encoding.UTF8);
        writer.Write(Magic); writer.Write(source); writer.Write(finalList.Count);
        foreach (var ids in finalList) { writer.Write(checked((byte)ids.Length)); foreach (ushort id in ids) writer.Write(styleNames[id]); }
        writer.Write(output.Count);
        foreach (var (hash, combo) in output)
        {
            for (int i = 0; i < 6; i++) writer.Write((byte)(hash >> (8 * i)));
            writer.Write((byte)combo); writer.Write((byte)(combo >> 8)); writer.Write((byte)(combo >> 16));
        }
        return output.Count;
    }
}
