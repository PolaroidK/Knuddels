namespace MyChannelDeploy.Core;

/// <summary>
/// Transport boundary for a complete, typed FTP tree read. Implementations must
/// fail rather than guess an entry type: an incomplete listing must never lead
/// to a planned deletion.
/// </summary>
public interface IRemoteTreeReader
{
    Task<RemoteTree> ReadTreeAsync(CancellationToken cancellationToken);

    /// <summary>Gets a size when the server can report it; otherwise returns null.</summary>
    Task<long?> GetFileSizeAsync(string relativePath, CancellationToken cancellationToken);

    /// <summary>
    /// Downloads one file and calculates its SHA-256 from the received bytes.
    /// Returns null only if the file disappeared before it could be read.
    /// </summary>
    Task<FileState?> ReadFileStateAsync(string relativePath, CancellationToken cancellationToken);
}

public sealed record RemoteTree(IReadOnlySet<string> Files, IReadOnlySet<string> Directories)
{
    /// <summary>
    /// Sizes reported by FTP directory listings. Missing entries cause the
    /// scanner to use the separate SIZE command before comparing content.
    /// </summary>
    public IReadOnlyDictionary<string, long?> FileSizes { get; init; } =
        new Dictionary<string, long?>(StringComparer.Ordinal);
}

public sealed record ScanProgress(int Position, int Total, string RelativePath);
