using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Reine Entscheidungen: keine Übertragung, Persistierung oder Dateimanipulation.
internal static class SharedMusicConflictPolicy
{
    internal static bool SharedVersionChanged(SharedLocalFile prior, MusicEntry current) =>
        prior.SharedBaseSha256 != current.EffectiveSha256 || prior.TagsJson != (current.Tags?.Serialize() ?? "")
        || !(prior.RemoteFileName.Length > 0 ? prior.RemoteFileName : prior.RelativePath).Equals(current.DownloadFileName, StringComparison.Ordinal);

    internal static string LocalRelativePath(SharedLocalFile? prior, string cloudRelative)
    {
        string baseline = prior is not null && prior.RemoteFileName.Length > 0 ? prior.RemoteFileName : prior?.RelativePath ?? "";
        return prior is not null && baseline.Equals(cloudRelative, StringComparison.Ordinal) ? prior.RelativePath : cloudRelative;
    }
}
