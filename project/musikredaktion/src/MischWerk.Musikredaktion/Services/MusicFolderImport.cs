using System.IO;
using System.Security.Cryptography;

namespace MischWerk.Musikredaktion.Services;

public static class MusicFolderImport
{
    public static Task<IReadOnlyList<string>> ImportAsync(IEnumerable<string> paths, string directory, CancellationToken ct = default,
        Func<string, bool>? include = null) => Task.Run<IReadOnlyList<string>>(async () =>
    {
        string root = Path.GetFullPath(directory);
        string prefix = root.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        Directory.CreateDirectory(root);
        // Vor dem Kopieren erfassen, damit eine Dateiablage mit Ziel innerhalb der Quelle nicht rekursiv weiterwächst.
        List<(string Source, string Relative)> files = [];
        foreach (string path in paths.ToArray())
        {
            ct.ThrowIfCancellationRequested();
            if (Directory.Exists(path))
            {
                if (File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)) continue;
                string folder = Path.GetFullPath(path);
                string name = Path.GetFileName(Path.TrimEndingDirectorySeparator(folder));
                if (string.IsNullOrWhiteSpace(name)) name = "Import";
                foreach (string file in SharedMusicFiles.Enumerate(folder))
                    files.Add((file, Path.Combine(name, Path.GetRelativePath(folder, file))));
            }
            else if (File.Exists(path)) files.Add((Path.GetFullPath(path), Path.GetFileName(path)));
        }
        HashSet<string> imported = new(StringComparer.OrdinalIgnoreCase);
        foreach (var (source, relative) in files)
        {
            ct.ThrowIfCancellationRequested();
            if (!SharedMusicFiles.IsAudio(source) || include is not null && !include(source)
                || File.GetAttributes(source).HasFlag(FileAttributes.ReparsePoint)) continue;
            if (source.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) { imported.Add(source); continue; }
            string target = Path.GetFullPath(Path.Combine(root, relative));
            if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new IOException("Die Dateiablage liegt außerhalb des Musikordners.");
            for (string? parent = Path.GetDirectoryName(target); parent is not null && !parent.Equals(root, StringComparison.OrdinalIgnoreCase); parent = Path.GetDirectoryName(parent))
                if (Directory.Exists(parent) && File.GetAttributes(parent).HasFlag(FileAttributes.ReparsePoint)) throw new IOException("Der Ziel-Unterordner ist eine Verknüpfung.");
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            if (File.Exists(target))
            {
                await using var a = File.OpenRead(source);
                await using var b = File.OpenRead(target);
                byte[] sourceHash = await SHA256.HashDataAsync(a, ct);
                byte[] targetHash = await SHA256.HashDataAsync(b, ct);
                if (sourceHash.SequenceEqual(targetHash)) { imported.Add(target); continue; }
                int number = 2;
                string parent = Path.GetDirectoryName(target)!;
                bool reused = false;
                while (true)
                {
                    target = Path.Combine(parent, $"{Path.GetFileNameWithoutExtension(source)} ({number++}){Path.GetExtension(source)}");
                    if (!File.Exists(target)) break;
                    await using var candidate = File.OpenRead(target);
                    byte[] candidateHash = await SHA256.HashDataAsync(candidate, ct);
                    if (sourceHash.SequenceEqual(candidateHash)) { reused = true; break; }
                }
                if (reused) { imported.Add(target); continue; }
            }
            string temp = target + "." + Guid.NewGuid().ToString("N") + ".mischwerk-tmp";
            try
            {
                await using (var input = File.OpenRead(source))
                await using (var output = File.Create(temp)) await input.CopyToAsync(output, ct);
                File.Move(temp, target);
                imported.Add(target);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        return imported.ToArray();
    }, ct);
}
