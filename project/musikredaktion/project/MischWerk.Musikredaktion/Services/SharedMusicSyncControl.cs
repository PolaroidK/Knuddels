namespace MischWerk.Musikredaktion.Services;

public enum SharedMusicInterruption { None, Paused, Stopped }

// Bedienaktionen stoppen an Titelgrenzen; laufende Datei-/Katalogtransaktionen
// werden vollständig bestätigt. Der Lebenszyklus besitzt weiterhin seinen Token.
public sealed class SharedMusicSyncControl
{
    int interruption;
    public SharedMusicInterruption Interruption => (SharedMusicInterruption)Volatile.Read(ref interruption);
    public void Pause() => Interlocked.CompareExchange(ref interruption, (int)SharedMusicInterruption.Paused, 0);
    public void Stop() => Interlocked.Exchange(ref interruption, (int)SharedMusicInterruption.Stopped);
}

public sealed record SharedMusicSyncIssue(string Key, string DocumentId, string Title, string RelativePath,
    string Message, bool IsDownload, bool AutomaticRetry, bool ConnectionFailure = false);

public sealed record SharedMusicRetrySelection(IReadOnlySet<string> LocalPaths, IReadOnlySet<string> DownloadIds);

internal static class SharedMusicSyncErrors
{
    internal static string Describe(Exception error) => error switch
    {
        OperationCanceledException => "Die Cloudanfrage hat zu lange gedauert. Bitte den Titel erneut abgleichen.",
        System.Net.Http.HttpRequestException => "Die Verbindung zur Cloud ist unterbrochen. Bitte den Titel erneut abgleichen.",
        _ => error.Message
    };
}
