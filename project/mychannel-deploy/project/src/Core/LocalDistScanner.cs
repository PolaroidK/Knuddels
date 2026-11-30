using System.IO;
using System.Security.Cryptography;

namespace MyChannelDeploy.Core;

/// <summary>A complete, stable local dist snapshot used to make deployment decisions.</summary>
public sealed record LocalDistSnapshot(
    IReadOnlyDictionary<string, FileState> Files,
    IReadOnlySet<string> Directories)
{
    /// <summary>
    /// An empty dist folder, including one being atomically replaced, can never
    /// authorize remote removals. The caller must also discard snapshots whose
    /// stable read raised an exception.
    /// </summary>
    public bool AllowsRemoteDeletes => Files.Count > 0 || Directories.Count > 0;

    public IReadOnlyList<PlannedAction> MakeSyncPlan(string distDirectory, ServerState server) =>
        SyncPlanner.MakeSyncPlan(distDirectory, Files, Directories, server, AllowsRemoteDeletes);
}

public static class LocalDistScanner
{
    /// <summary>
    /// Reads every deployable file with Windows delete-sharing and verifies its
    /// metadata before and after hashing. A changed or inaccessible file aborts
    /// the entire snapshot instead of causing a partial deletion plan.
    /// </summary>
    public static LocalDistSnapshot ReadStable(string distDirectory)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(distDirectory);
        var root = new DirectoryInfo(distDirectory);
        if (!root.Exists)
        {
            throw new DirectoryNotFoundException($"dist-Ordner fehlt: {distDirectory}");
        }

        var before = DirectoryMarker.Read(root);
        var files = new Dictionary<string, FileState>(StringComparer.Ordinal);
        var directories = new HashSet<string>(StringComparer.Ordinal);
        // Materialize the enumerations before any potentially long-running
        // hashing. This releases Windows' directory enumeration handles
        // immediately, so an atomic dist replacement is never held up by the
        // monitor while it reads file content.
        var deployableDirectories = root.EnumerateDirectories("*", SearchOption.AllDirectories)
            .Where(directory => IsDeployable(root, directory))
            .ToArray();
        var deployableFiles = root.EnumerateFiles("*", SearchOption.AllDirectories)
            .Where(file => IsDeployable(root, file))
            .ToArray();

        foreach (var directory in deployableDirectories)
        {
            directories.Add(RelativePath.Validate(Path.GetRelativePath(root.FullName, directory.FullName).Replace('\\', '/')));
        }

        foreach (var file in deployableFiles)
        {
            var relative = RelativePath.Validate(Path.GetRelativePath(root.FullName, file.FullName).Replace('\\', '/'));
            files.Add(relative, ReadStableFile(file));
        }

        if (!before.Equals(DirectoryMarker.Read(root)))
        {
            throw new IOException("dist wurde während der Prüfung ersetzt oder geändert.");
        }

        return new LocalDistSnapshot(files, directories);
    }

    private static FileState ReadStableFile(FileInfo file)
    {
        file.Refresh();
        var beforeLength = file.Length;
        var beforeWrite = file.LastWriteTimeUtc;
        using var stream = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buffer = new byte[64 * 1024];
        long readTotal = 0;
        while (true)
        {
            var read = stream.Read(buffer, 0, buffer.Length);
            if (read == 0)
            {
                break;
            }

            hash.AppendData(buffer, 0, read);
            readTotal += read;
        }

        file.Refresh();
        if (beforeLength != readTotal || file.Length != beforeLength || file.LastWriteTimeUtc != beforeWrite)
        {
            throw new IOException($"Datei wurde während des Lesens geändert: {file.FullName}");
        }

        return new FileState(beforeLength, Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant());
    }

    private static bool IsDeployable(DirectoryInfo root, FileSystemInfo item)
    {
        if ((item.Attributes & FileAttributes.ReparsePoint) != 0)
        {
            return false;
        }

        var relative = Path.GetRelativePath(root.FullName, item.FullName);
        return !relative.Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar).Any(part => part.StartsWith(".", StringComparison.Ordinal));
    }

    private readonly record struct DirectoryMarker(DateTime CreationTimeUtc, DateTime LastWriteTimeUtc, FileAttributes Attributes)
    {
        public static DirectoryMarker Read(DirectoryInfo directory)
        {
            directory.Refresh();
            if (!directory.Exists)
            {
                throw new DirectoryNotFoundException($"dist-Ordner fehlt: {directory.FullName}");
            }

            return new DirectoryMarker(directory.CreationTimeUtc, directory.LastWriteTimeUtc, directory.Attributes);
        }
    }
}
