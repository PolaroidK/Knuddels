using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using Aufbereitung;
using Aufbereitung.Audio;

namespace MischWerk.Musikredaktion.Services;

// Der Katalog speichert die kleine Tag-Hülle und den Bearbeitungsstand atomar.
// Unveränderte MPEG-Daten bleiben im vorhandenen Storage-Objekt.
public sealed record SharedAudioMetadata(int Version, string AudioHash, string FileHash, long FileSize,
    string Prefix, string Suffix, ProcessingStamp? Processing)
{
    internal const int MaximumJsonLength = 180000;

    /// <summary>Schlanke Fassung ohne Tag-Hülle für Anzeige und Laufkatalog. Hashes, Größe und
    /// Bearbeitungsstand bleiben erhalten; Anwenden oder Hochladen ist damit ausgeschlossen.</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool EnvelopeOmitted { get; init; }
    internal SharedAudioMetadata WithoutEnvelope() => this with { Prefix = "", Suffix = "", EnvelopeOmitted = true };
    void EnsureEnvelope()
    {
        if (EnvelopeOmitted) throw new InvalidOperationException("Die vollständige gemeinsame Tag-Hülle wurde nicht geladen.");
    }
    internal static string? AudioIdentity(string path, CancellationToken ct, bool preparedMp3 = false)
    {
        if (!preparedMp3 && !Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return null;
        using var file = File.OpenRead(path); var (start, end) = SharedMp3Protocol.Bounds(file);
        return HashAudio(file, start, end, ct);
    }
    public static SharedAudioMetadata? Read(string path, string hash, CancellationToken ct = default, bool preparedMp3 = false)
    {
        if (!preparedMp3 && !Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return null;
        using var file = File.OpenRead(path);
        var (start, end) = SharedMp3Protocol.Bounds(file);
        if (start + file.Length - end > 65536) return null;
        byte[] prefix = new byte[checked((int)start)], suffix = new byte[checked((int)(file.Length - end))];
        file.Position = 0; file.ReadExactly(prefix); file.Position = end; file.ReadExactly(suffix);
        string audioHash = HashAudio(file, start, end, ct);
        var stamp = ProcessingCache.Current.Find(hash);
        var result = new SharedAudioMetadata(1, audioHash, hash.ToLowerInvariant(), file.Length,
            Convert.ToBase64String(prefix), Convert.ToBase64String(suffix), stamp);
        return result.Serialize().Length <= MaximumJsonLength ? result : null;
    }

    internal string Serialize() { EnsureEnvelope(); return JsonSerializer.Serialize(this); }
    internal static SharedAudioMetadata? Parse(string json)
    {
        if (json.Length == 0) return null;
        if (json.Length > MaximumJsonLength) throw new InvalidDataException("Die gemeinsamen Metadaten sind zu groß.");
        try
        {
            var state = JsonSerializer.Deserialize<SharedAudioMetadata>(json);
            if (state is null || state.Version != 1 || !IsHash(state.AudioHash) || !IsHash(state.FileHash)
                || state.FileSize <= 0 || state.FileSize > 5L * 1024 * 1024 * 1024
                || state.Prefix is null || state.Suffix is null
                || Convert.FromBase64String(state.Prefix).Length + Convert.FromBase64String(state.Suffix).Length > 65536
                || (state.Processing is not null && (!ProcessingCache.IsValid(state.Processing)
                    || !state.Processing.Hash.Equals(state.FileHash, StringComparison.OrdinalIgnoreCase))))
                throw new InvalidDataException("Die gemeinsamen Metadaten sind ungültig.");
            return state;
        }
        catch (Exception ex) when (ex is JsonException or FormatException)
        { throw new InvalidDataException("Die gemeinsamen Metadaten sind nicht lesbar.", ex); }
    }
    static bool IsHash(string? hash) => hash is { Length: 64 } && hash.All(Uri.IsHexDigit);

    static string HashAudio(FileStream file, long start, long end, CancellationToken ct)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        byte[] buffer = new byte[131072]; file.Position = start;
        for (long left = end - start; left > 0;)
        {
            ct.ThrowIfCancellationRequested();
            int read = file.Read(buffer, 0, (int)Math.Min(left, buffer.Length));
            if (read == 0) throw new EndOfStreamException();
            hash.AppendData(buffer.AsSpan(0, read)); left -= read;
        }
        return Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
    }

    internal bool CanApply(string path, CancellationToken ct = default)
    {
        using var file = File.OpenRead(path); var (start, end) = SharedMp3Protocol.Bounds(file);
        return HashAudio(file, start, end, ct) == AudioHash;
    }

    // Der Aufrufer hält die Dateisperre der Synchronisation und prüft die lokale Ausgangsversion.
    internal void Apply(string source, string destination, CancellationToken ct = default)
    {
        EnsureEnvelope();
        using var file = File.OpenRead(source); var (start, end) = SharedMp3Protocol.Bounds(file);
        if (HashAudio(file, start, end, ct) != AudioHash) throw new InvalidDataException("Die Metadaten gehören zu einer anderen Audiospur.");
        using (var target = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            target.Write(Convert.FromBase64String(Prefix)); file.Position = start;
            byte[] buffer = new byte[131072];
            for (long left = end - start; left > 0;)
            {
                ct.ThrowIfCancellationRequested();
                int read = file.Read(buffer, 0, (int)Math.Min(left, buffer.Length));
                if (read == 0) throw new EndOfStreamException();
                target.Write(buffer, 0, read); left -= read;
            }
            target.Write(Convert.FromBase64String(Suffix)); target.Flush(true);
        }
        using var result = File.OpenRead(destination);
        if (result.Length != FileSize || !Convert.ToHexString(SHA256.HashData(result)).Equals(FileHash, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Die gemeinsamen Metadaten ergeben keine gültige Dateifassung.");
    }

    internal void RememberProcessing()
    {
        if (Processing is not null)
            ProcessingCache.Current.Remember(Processing with { Hash = FileHash.ToUpperInvariant() });
    }

    internal static async Task RememberCutAsync(string path, ProcessingStamp previous)
    {
        var track = await Task.Run(() => Cleaner.Read(path));
        if (track.OriginalHash.Equals(previous.Hash, StringComparison.OrdinalIgnoreCase)) return;
        // Nur ein echter Schnitt mit unverändert übernommenen Angaben erbt deren Bestätigung.
        if (track.Title != previous.Title || track.Artist != previous.Artist || !track.Genres.SequenceEqual(previous.Genres)
            || track.ReleaseYear != previous.ReleaseYear) return;
        track.MetadataReviewed = previous.MetadataReviewed;
        track.ConfirmedRecording = previous.ConfirmedRecording;
        track.GenreSource = previous.GenreSource;
        track.GainAlreadyApplied = previous.GainRevision == ProcessingStamp.CurrentGainRevision;
        track.NameVerificationPending = !track.MetadataReviewed && previous.ConfirmedRecording is null;
        track.ReleaseYearSource = previous.ReleaseYearSource.StartsWith("Manuell", StringComparison.Ordinal) ? YearSource.Manual : track.ReleaseYearSource;
        await Task.Run(() => Cleaner.Apply(track, new CleaningBatch(), false));
        await Task.Run(() => ProcessingCache.Current.Save());
    }
}
