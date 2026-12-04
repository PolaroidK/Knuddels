using Aufbereitung;
using System.IO;

namespace MischWerk.Musikredaktion.Services;

public sealed record SharedAudioState(string AudioSha256, int GainRevision, string DownloadSha256)
{
    internal void Remember(string path, string expectedAudioSha256, string actualFileHash)
    {
        if (AudioSha256 != expectedAudioSha256 || GainRevision <= 0) return;
        var previous = ProcessingCache.Current.Find(actualFileHash);
        if (previous is not null)
        {
            ProcessingCache.Current.Remember(previous with { GainRevision = Math.Max(previous.GainRevision, GainRevision) });
            return;
        }
        // Nur bestätigten Gain übernehmen, keine Bereinigung oder manuelle Prüfung erfinden.
        var track = Cleaner.Read(path);
        var stamp = ProcessingStamp.From(track, actualFileHash, false) with { CleanRevision = 0, GainRevision = GainRevision };
        ProcessingCache.Current.Remember(stamp);
    }
}
