using System.IO;
using System.Security.Cryptography;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;

namespace MischWerk.Musikredaktion.Services;

internal sealed record RampFileSnapshot(string Path, string Title, string Artist, string FileHash, string AudioHash, RampMetadata? Ramp);

internal static class RampFileStore
{
    internal static RampFileSnapshot Read(string path, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        string hash = Hash(path, ct);
        string audio = SharedAudioMetadata.AudioIdentity(path, ct, true) ?? throw new InvalidDataException("Keine gültige MP3-Audiospur.");
        using var tags = TagLib.File.Create(path, "taglib/mp3", TagLib.ReadStyle.Average);
        string title = string.IsNullOrWhiteSpace(tags.Tag.Title) ? System.IO.Path.GetFileNameWithoutExtension(path) : tags.Tag.Title;
        string artist = string.Join(" & ", tags.Tag.Performers);
        var ramp = RampTagCodec.Read(path, audio, true);
        if (Hash(path, ct) != hash) throw new IOException("Der Titel wird gerade bearbeitet.");
        return new(path, title, artist, hash, audio, ramp);
    }

    internal static bool Apply(RampFileSnapshot basis, RampMetadata value, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (Hash(basis.Path, ct) != basis.FileHash) return false;
        var processing = ProcessingCache.Current.Find(basis.FileHash);
        var current = RampTagCodec.Read(basis.Path, basis.AudioHash, true);
        if (value.Origin == "automatic" && current?.Origin == "manual") return false;
        string temporary = System.IO.Path.Combine(System.IO.Path.GetDirectoryName(basis.Path)!, ".Aufbereitung-Ramp-" + Guid.NewGuid().ToString("N") + ".mp3");
        try
        {
            File.Copy(basis.Path, temporary);
            RampTagCodec.WritePreparedCopy(temporary, value, basis.AudioHash);
            ct.ThrowIfCancellationRequested();
            if (Hash(basis.Path, ct) != basis.FileHash) return false;
            if (processing is not null)
            {
                string preparedHash = Hash(temporary, ct).ToUpperInvariant();
                ProcessingCache.Current.Remember(processing with { Hash = preparedHash,
                    Classification = processing.Classification is { } classification ? classification with { Hash = preparedHash } : null });
                // Den hashgebundenen Prüf- und Gainstand vor dem atomaren
                // Dateiaustausch sichern. Bei Speicherfehler bleibt die Quelle stehen.
                ProcessingCache.Current.Save();
            }
            ct.ThrowIfCancellationRequested();
            MusicFileAccess.ReplacePreparedAsync(temporary, basis.Path, basis.FileHash, ct).GetAwaiter().GetResult();
            return true;
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }

    internal static string Hash(string path, CancellationToken ct)
    {
        using var stream = File.OpenRead(path);
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        byte[] buffer = new byte[65536];
        for (int read; (read = stream.Read(buffer)) > 0;) { ct.ThrowIfCancellationRequested(); hash.AppendData(buffer.AsSpan(0, read)); }
        return Convert.ToHexStringLower(hash.GetHashAndReset());
    }

    internal static RampMetadata Automatic(RampFileSnapshot basis, RampAnalysisResult result) => new(1, basis.Ramp?.Scope ?? "local",
        basis.Ramp?.CatalogId, RampMetadataFormat.HashAlgorithm, basis.AudioHash, result.State, result.RampMs,
        result.DurationMs, result.State == "unavailable" ? 0 : result.AnalyzedUntilMs, result.UncertaintyMs,
        result.State == "unavailable" ? null : SeparatedRampAnalyzer.Method, result.State == "unavailable" ? null : SeparatedRampAnalyzer.ModelSha256,
        result.State == "unavailable" ? null : SeparatedRampAnalyzer.Version, "automatic", checked((basis.Ramp?.Revision ?? 0) + 1), DateTime.UtcNow.ToString("O"));
}
