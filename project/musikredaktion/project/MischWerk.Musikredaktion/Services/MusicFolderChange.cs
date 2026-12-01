using System.IO;

namespace MischWerk.Musikredaktion.Services;

// Erst nach erfolgreicher Persistierung darf die Oberfläche ihre Quellen umschalten.
internal static class MusicFolderChange
{
    internal static Task<MusicFolderSettings> PersistAsync(MusicFolderSettings previous, string path, CancellationToken ct) => Task.Run(() =>
    {
        ct.ThrowIfCancellationRequested();
        var next = previous with { MusicFolderPath = Path.GetFullPath(path) };
        Directory.CreateDirectory(next.MusicDirectory);
        next.Save(ct);
        return next with { LoadError = null };
    }, ct);
}
