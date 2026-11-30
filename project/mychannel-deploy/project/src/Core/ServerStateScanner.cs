using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>Creates a fresh in-memory FTP baseline using the required size-first rule.</summary>
public sealed class ServerStateScanner
{
    /// <summary>
    /// Reads every remote entry. A size mismatch is conclusive and does not
    /// download obsolete remote content. Equal or unknown sizes always cause a
    /// complete content hash download before the file is considered unchanged.
    /// </summary>
    public async Task<ServerState> ScanAsync(
        IRemoteTreeReader remote,
        IReadOnlyDictionary<string, FileState> localFiles,
        IProgress<ScanProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(remote);
        ArgumentNullException.ThrowIfNull(localFiles);

        var tree = await remote.ReadTreeAsync(cancellationToken);
        var server = new ServerState();
        foreach (var directory in tree.Directories)
        {
            server.Directories.Add(RelativePath.Validate(directory));
        }

        var files = tree.Files.OrderBy(relative => relative, StringComparer.Ordinal).ToArray();
        if (files.Length == 0)
        {
            return server;
        }

        var completed = 0;
        foreach (var relative in files)
        {
            tree.FileSizes.TryGetValue(relative, out var listedSize);
            // A number of FTP hosts reject simultaneous passive data channels.
            // One persistent, ordered connection is slower than unrestricted
            // parallelism but reliable for every supported host.
            var check = await ReadFileStateAsync(relative, listedSize, localFiles, remote, () =>
            {
                var position = Interlocked.Increment(ref completed);
                progress?.Report(new ScanProgress(position, files.Length, relative));
            }, cancellationToken);
            if (check.State is not null)
            {
                server.Files[check.RelativePath] = check.State;
            }
        }

        return server;
    }

    private static async Task<FileCheck> ReadFileStateAsync(
        string sourceRelative,
        long? listedSize,
        IReadOnlyDictionary<string, FileState> localFiles,
        IRemoteTreeReader remote,
        Action completed,
        CancellationToken cancellationToken)
    {
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            var relative = RelativePath.Validate(sourceRelative);
            // LIST and SIZE both report the remote file size. Using the typed
            // LIST size removes one FTP round-trip for every listed file.
            var reportedSize = listedSize ?? await remote.GetFileSizeAsync(relative, cancellationToken);
            if (reportedSize is < 0)
            {
                throw new InvalidDataException($"FTP-Server lieferte eine ungültige Dateigröße für {relative}.");
            }

            if (reportedSize is not null && localFiles.TryGetValue(relative, out var local) && local.Size != reportedSize.Value)
            {
                // A size mismatch proves a required upload. The empty hash is
                // never evidence of equality: MakeSyncPlan will already choose
                // upload from the differing size.
                return new FileCheck(relative, new FileState(reportedSize.Value, string.Empty));
            }

            return new FileCheck(relative, await remote.ReadFileStateAsync(relative, cancellationToken));
        }
        finally
        {
            completed();
        }
    }

    private sealed record FileCheck(string RelativePath, FileState? State);
}
