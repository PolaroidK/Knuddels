using System.IO;
using Aufbereitung;
using Aufbereitung.Audio;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

// Ausschließlich eigene temporäre Fassungen; die persönliche Quelle bleibt erhalten.
internal sealed class SharedMusicPreparedFile : IDisposable
{
    readonly List<string> temporary = [];
    internal string Path { get; private set; } = "";
    internal string Hash { get; private set; } = "";
    internal string AudioHash { get; private set; } = "";
    internal SharedAudioMetadata? Metadata { get; private set; }
    internal ProcessingStamp? Processing { get; private set; }
    internal SharedTagValues? Tags { get; private set; }
    internal string OtherTagsHash { get; private set; } = "";
    internal long Size => new FileInfo(Path).Length;
    internal string NewTemporary(string source)
    {
        string path = source + "." + Guid.NewGuid().ToString("N") + ".mischwerk-tmp";
        temporary.Add(path); return path;
    }
    internal static async Task<SharedMusicPreparedFile> CreateAsync(string source, string originalHash, CancellationToken ct)
    {
        var result = new SharedMusicPreparedFile { Path = source, Hash = originalHash, Processing = ProcessingCache.Current.Find(originalHash) };
        try
        {
            if (!System.IO.Path.GetExtension(source).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return result;
            (result.Tags, result.OtherTagsHash) = SharedMusicTagCodec.Read(source, originalHash);
            if (RampTagCodec.HasOwnFrame(source))
            {
                result.Path = result.NewTemporary(source);
                File.Copy(source, result.Path); RampTagCodec.RemoveFromPreparedCopy(result.Path);
                result.Hash = await ComputeSha256Async(result.Path, ct);
            }
            result.Metadata = SharedAudioMetadata.Read(result.Path, result.Hash, ct, true);
            result.AudioHash = result.Metadata?.AudioHash ?? SharedAudioMetadata.AudioIdentity(result.Path, ct, true) ?? "";
            if (result.Metadata is not null && result.Processing is { } stamp)
            {
                stamp = stamp with { Hash = result.Hash.ToUpperInvariant(), Classification = stamp.Classification is { } classification ? classification with { Hash = result.Hash.ToUpperInvariant() } : null };
                result.Metadata = result.Metadata with { Processing = stamp };
            }
            return result;
        }
        catch { result.Dispose(); throw; }
    }

    internal async Task KeepSharedTagsAsync(string original, SharedAudioMetadata? shared, string? sharedObjectCopy, CancellationToken ct)
    {
        if (!System.IO.Path.GetExtension(original).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) throw new IOException("Die unveränderten gemeinsamen Tags dieser Audiofassung können gerade nicht übernommen werden.");
        string output = NewTemporary(original);
        using var audio = File.OpenRead(original);
        var (start, end) = SharedMp3Protocol.Bounds(audio);
        await using (var target = new FileStream(output, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            if (shared is not null) await target.WriteAsync(Convert.FromBase64String(shared.Prefix), ct);
            else
            {
                using var old = File.OpenRead(sharedObjectCopy ?? throw new InvalidDataException("Die gemeinsame Tagfassung fehlt."));
                var (oldStart, _) = SharedMp3Protocol.Bounds(old); await Copy(old, 0, oldStart, target, ct);
            }
            await Copy(audio, start, end - start, target, ct);
            if (shared is not null) await target.WriteAsync(Convert.FromBase64String(shared.Suffix), ct);
            else
            {
                using var old = File.OpenRead(sharedObjectCopy!); var (_, oldEnd) = SharedMp3Protocol.Bounds(old);
                await Copy(old, oldEnd, old.Length - oldEnd, target, ct);
            }
            await target.FlushAsync(ct);
        }
        Path = output; Hash = await ComputeSha256Async(output, ct);
        Metadata = SharedAudioMetadata.Read(output, Hash, ct, true);
        if (Metadata is not null && shared?.Processing is { } prior)
        {
            Metadata = Metadata with { Processing = prior with
            {
                Hash = Hash.ToUpperInvariant(), Seconds = Processing?.Seconds ?? prior.Seconds,
                SampleRate = Processing?.SampleRate ?? prior.SampleRate, Channels = Processing?.Channels ?? prior.Channels,
                GainRevision = Processing?.GainRevision ?? prior.GainRevision,
                Classification = prior.Classification is { } classification ? classification with { Hash = Hash.ToUpperInvariant() } : null
            } };
        }
        if (SharedAudioMetadata.AudioIdentity(output, ct, true) != AudioHash) throw new InvalidDataException("Die vorbereitete gemeinsame Fassung hat andere Audiodaten.");
    }
    static async Task Copy(FileStream source, long start, long count, Stream destination, CancellationToken ct)
    {
        source.Position = start; byte[] buffer = new byte[131072];
        while (count > 0)
        {
            int read = await source.ReadAsync(buffer.AsMemory(0, (int)Math.Min(count, buffer.Length)), ct);
            if (read == 0) throw new EndOfStreamException();
            await destination.WriteAsync(buffer.AsMemory(0, read), ct); count -= read;
        }
    }
    public void Dispose() { foreach (string path in temporary) if (File.Exists(path)) File.Delete(path); }
}
