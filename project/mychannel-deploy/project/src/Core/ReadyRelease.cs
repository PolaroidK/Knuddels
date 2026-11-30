using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MyChannelDeploy.Core;

public sealed record ReleaseFile(string Path, long Size, string Sha256);
public sealed record ReadyManifest(int SchemaVersion, string AppName, string AppVersion, int BuildNumber,
    string ReleaseId, List<ReleaseFile> Files);

/// <summary>Ein Upload verwendet ausschließlich eine vollständig geprüfte eigene Kopie.</summary>
public sealed class ReadyRelease : IDisposable
{
    public string Directory { get; }
    public LocalDistSnapshot Snapshot { get; }
    public string ContentId { get; }
    public ReadyManifest Manifest { get; }
    private ReadyRelease(string directory, ReadyManifest manifest, LocalDistSnapshot snapshot)
    {
        Directory = directory; Manifest = manifest; Snapshot = snapshot;
        ContentId = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n",
            manifest.Files.OrderBy(f => f.Path, StringComparer.Ordinal).Select(f => $"{f.Path}\t{f.Size}\t{f.Sha256.ToLowerInvariant()}")))));
    }

    public static ReadyRelease Capture(string source, string readyFile, string appName, string? stagingRoot = null)
    {
        source = System.IO.Path.GetFullPath(source); readyFile = System.IO.Path.GetFullPath(readyFile);
        RejectLinks(source); RejectLinks(readyFile);
        if (readyFile.StartsWith(source.TrimEnd('\\', '/') + System.IO.Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Die Freigabe muss außerhalb des Uploadordners liegen.");
        using var approval = new FileStream(readyFile, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (approval.Length > 16 * 1024 * 1024) throw new InvalidDataException("Die Freigabe ist zu groß.");
        using var document = JsonDocument.Parse(approval);
        RejectDuplicateKeys(document.RootElement);
        var manifest = document.Deserialize<ReadyManifest>(new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
            ?? throw new InvalidDataException("Ungültige Freigabe.");
        if (manifest.SchemaVersion != 1 || manifest.AppName != appName || !System.Text.RegularExpressions.Regex.IsMatch(manifest.AppVersion ?? "", @"\A[0-9]+\.[0-9]+(?:\.[0-9]+)?\z")
            || manifest.BuildNumber < 1 || string.IsNullOrWhiteSpace(manifest.ReleaseId) || manifest.Files is not { Count: > 0 })
            throw new InvalidDataException("Appname, Version, Build oder Freigabeformat stimmt nicht.");
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var file in manifest.Files)
        {
            if (file is null || file.Path is null || file.Path.Contains('\\') || file.Path.Split('/').Any(p => p.Length == 0 || p is "." or ".." || p.EndsWith('.') || p.EndsWith(' '))
                || RelativePath.Validate(file.Path) != file.Path || file.Path.Contains(':') || !names.Add(file.Path)
                || file.Size < 0 || !System.Text.RegularExpressions.Regex.IsMatch(file.Sha256 ?? "", "^[a-fA-F0-9]{64}$"))
                throw new InvalidDataException("Ungültiges oder doppeltes Dateiinventar.");
        }
        ValidateInventory(source, names);
        stagingRoot ??= System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MyChannel Deploy", "transfers");
        System.IO.Directory.CreateDirectory(stagingRoot); RejectLinks(stagingRoot);
        var stage = System.IO.Path.Combine(stagingRoot, Guid.NewGuid().ToString("N"));
        System.IO.Directory.CreateDirectory(stage);
        try
        {
            foreach (var file in manifest.Files)
            {
                var original = System.IO.Path.Combine(source, file.Path.Replace('/', System.IO.Path.DirectorySeparatorChar));
                RejectLinks(original);
                var target = System.IO.Path.Combine(stage, file.Path.Replace('/', System.IO.Path.DirectorySeparatorChar));
                System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(target)!);
                using var input = new FileStream(original, FileMode.Open, FileAccess.Read, FileShare.Read);
                using (var output = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None)) input.CopyTo(output);
                using var verified = File.OpenRead(target);
                if (verified.Length != file.Size || !Convert.ToHexString(SHA256.HashData(verified)).Equals(file.Sha256, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Uploaddateien und Freigabe stimmen nicht überein.");
                File.SetAttributes(target, File.GetAttributes(target) | FileAttributes.ReadOnly);
            }
            ValidateInventory(source, names);
            var files = manifest.Files.ToDictionary(f => f.Path, f => new FileState(f.Size, f.Sha256.ToLowerInvariant()), StringComparer.Ordinal);
            var directories = new HashSet<string>(StringComparer.Ordinal);
            foreach (var path in files.Keys)
                for (var parent = System.IO.Path.GetDirectoryName(path)?.Replace('\\', '/'); !string.IsNullOrEmpty(parent); parent = System.IO.Path.GetDirectoryName(parent)?.Replace('\\', '/')) directories.Add(parent);
            return new ReadyRelease(stage, manifest, new LocalDistSnapshot(files, directories));
        }
        catch { RemoveStage(stage); throw; }
    }

    public static void RejectLinks(string path)
    {
        for (var current = System.IO.Path.GetFullPath(path); current is not null; current = System.IO.Path.GetDirectoryName(current))
            if ((File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) throw new InvalidDataException("Verknüpfungen sind als Freigabe oder Uploadquelle nicht erlaubt.");
    }

    private static void ValidateInventory(string source, HashSet<string> names)
    {
        var actual = new HashSet<string>(StringComparer.Ordinal);
        var pending = new Stack<string>(); pending.Push(source);
        while (pending.TryPop(out var directory))
            foreach (var entry in System.IO.Directory.EnumerateFileSystemEntries(directory))
            {
                RejectLinks(entry);
                if (System.IO.Directory.Exists(entry)) pending.Push(entry);
                else actual.Add(System.IO.Path.GetRelativePath(source, entry).Replace('\\', '/'));
            }
        if (!actual.SetEquals(names)) throw new InvalidDataException("Fehlende oder zusätzliche Dateien verhindern die Freigabe.");
    }

    internal static void RejectDuplicateKeys(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var property in element.EnumerateObject())
            { if (!names.Add(property.Name)) throw new InvalidDataException("Doppelte JSON-Felder sind nicht erlaubt."); RejectDuplicateKeys(property.Value); }
        }
        else if (element.ValueKind == JsonValueKind.Array) foreach (var item in element.EnumerateArray()) RejectDuplicateKeys(item);
    }

    // Produktinterner Lebenszyklus eigener Übertragungskopien, keine Repo-Bereinigung.
    private static void RemoveStage(string path)
    {
        foreach (var file in System.IO.Directory.EnumerateFiles(path, "*", SearchOption.AllDirectories)) File.SetAttributes(file, FileAttributes.Normal);
        System.IO.Directory.Delete(path, recursive: true);
    }
    public void Dispose() => RemoveStage(Directory);
}
