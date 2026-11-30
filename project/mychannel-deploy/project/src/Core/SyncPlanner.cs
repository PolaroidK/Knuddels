using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>Builds the shared manual and automatic deployment plan.</summary>
public static class SyncPlanner
{
    public static IReadOnlyList<PlannedAction> MakeSyncPlan(
        string distDirectory,
        IReadOnlyDictionary<string, FileState> localFiles,
        IReadOnlySet<string> localDirectories,
        ServerState server,
        bool allowRemoteDeletes = false)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(distDirectory);
        ArgumentNullException.ThrowIfNull(localFiles);
        ArgumentNullException.ThrowIfNull(localDirectories);
        ArgumentNullException.ThrowIfNull(server);

        var actions = new List<PlannedAction>();
        // FTP servers may report a missing parent directory as 553 "filename
        // not allowed".  Create the complete directory hierarchy before the
        // first upload below it, rather than relying on a server-specific
        // interpretation of STOR for a non-existent path.
        foreach (var relative in localDirectories.Except(server.Directories, StringComparer.Ordinal)
                     .OrderBy(item => item.Count(character => character == '/'))
                     .ThenBy(item => item, StringComparer.Ordinal))
        {
            actions.Add(new PlannedAction(PlannedOperation.CreateDirectory, RelativePath.Validate(relative)));
        }

        foreach (var (relative, local) in localFiles.OrderBy(item => item.Key, StringComparer.Ordinal))
        {
            var validRelative = RelativePath.Validate(relative);
            if (!server.Files.TryGetValue(validRelative, out var remote) || remote.Size != local.Size || !string.Equals(remote.Sha256, local.Sha256, StringComparison.OrdinalIgnoreCase))
            {
                actions.Add(new PlannedAction(PlannedOperation.Upload, validRelative, Path.Combine(distDirectory, validRelative.Replace('/', Path.DirectorySeparatorChar))));
            }
        }

        if (allowRemoteDeletes)
        {
            foreach (var relative in server.Files.Keys.Except(localFiles.Keys, StringComparer.Ordinal).OrderBy(item => item, StringComparer.Ordinal))
            {
                actions.Add(new PlannedAction(PlannedOperation.DeleteFile, RelativePath.Validate(relative)));
            }

            foreach (var relative in server.Directories.Except(localDirectories, StringComparer.Ordinal).OrderByDescending(item => item.Count(character => character == '/')).ThenBy(item => item, StringComparer.Ordinal))
            {
                actions.Add(new PlannedAction(PlannedOperation.DeleteDirectory, RelativePath.Validate(relative)));
            }
        }

        return actions;
    }

    /// <summary>Commits only an already successful individual upload to memory.</summary>
    public static void UpdateServerAfterUpload(ServerState server, string relativePath, FileState state)
    {
        ArgumentNullException.ThrowIfNull(server);
        ArgumentNullException.ThrowIfNull(state);
        relativePath = RelativePath.Validate(relativePath);
        server.Files[relativePath] = state;

        var segments = relativePath.Split('/');
        for (var length = 1; length < segments.Length; length++)
        {
            server.Directories.Add(string.Join('/', segments.Take(length)));
        }
    }
}
