using System.IO;
using System.Security.Cryptography;
using Aufbereitung;
using Microsoft.VisualBasic.FileIO;
using MischWerk.MusikDownload;

namespace MischWerk.Musikredaktion.Services;

// Ein Fehler eines Tag-Schreibers oder des NLayer-Dekoders allein belegt keinen
// Dateidefekt. Erst eine unabhängige vollständige Audioprüfung darf aussortieren.
internal sealed class DefectiveAudioSorter(string root, string? executable = null)
{
    readonly string musicRoot = Path.GetFullPath(root);
    readonly string decoder = executable ?? Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge", "ffmpeg.exe");
    internal Action<string> Recycle { get; init; } = path => FileSystem.DeleteFile(path, UIOption.OnlyErrorDialogs,
        RecycleOption.SendToRecycleBin, UICancelOption.ThrowException);

    internal async Task<bool> TryRecycleAsync(Track track, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        string path = Path.GetFullPath(track.Path);
        string relative = Path.GetRelativePath(musicRoot, path);
        if (Path.IsPathRooted(relative) || relative.Split(['/', '\\']).Contains("..")
            || !Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)
            || AppPaths.IsWorkingFile(path) || !File.Exists(path) || !File.Exists(decoder)) return false;
        // Auch Verzeichnisverknüpfungen dürfen nicht aus dem Musikordner führen.
        for (string? current = path; current is not null; current = Path.GetDirectoryName(current))
        {
            if ((File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) return false;
            if (current.Equals(musicRoot, StringComparison.OrdinalIgnoreCase)) break;
        }
        using var source = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        string identity = LocalFileIdentity.Of(path);
        if (identity.Length == 0) return false;
        string hash = Convert.ToHexString(await SHA256.HashDataAsync(source, token));
        if (track.OriginalHash.Length > 0 && hash != track.OriginalHash) return false;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromMinutes(2));
        bool corruptPacket = false;
        int code;
        try
        {
            code = await new ProcessRunner().RunAsync(decoder,
                ["-hide_banner", "-v", "error", "-xerror", "-nostdin", "-i", path, "-map", "0:a:0", "-f", "null", "-"],
                (line, error) =>
                {
                    // Generische Prozessfehler, fehlende Werkzeuge und Dateisperren
                    // sind keine Erlaubnis, eine Musikdatei auszusortieren.
                    if (error && (line.Contains("Invalid data found when processing input", StringComparison.Ordinal)
                        || line.Contains("Error while decoding stream", StringComparison.Ordinal)
                        || line.Contains("Header missing", StringComparison.Ordinal))) corruptPacket = true;
                }, timeout.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
        token.ThrowIfCancellationRequested();
        if (code == 0 || !corruptPacket || LocalFileIdentity.Of(path) != identity) return false;
        // Der geprüfte offene Dateistand bleibt bis zur Papierkorbaktion gegen
        // Schreibzugriffe geschützt; eine inzwischen ersetzte Datei bleibt erhalten.
        if (AtomicFileStore.Hash(path) != hash) return false;
        token.ThrowIfCancellationRequested();
        Recycle(path);
        return !File.Exists(path);
    }
}
