using System.Security.Cryptography;
using System.Text.Json;

namespace Aufbereitung;

internal sealed record AssessmentResetState(int Revision, int Epoch, int ResetCount, DateTime? LastResetUtc, string BackupFolder, bool AwaitingFirstImport = false);
internal sealed record AssessmentResetJournal(int Revision, DateTime CreatedUtc, int PreviousEpoch, int NewEpoch,
    string[] PreservedFiles, string[] PreservedAudioEvidence, string[] Files);

internal static class AssessmentReset
{
    const int CurrentRevision = 1;
    static readonly object Gate = new();
    static string cachedRoot = "";
    static DateTime cachedWriteUtc;
    static int cachedEpoch;

    internal static string StatePath(string root) => Path.Combine(root, "Bewertungsreset.json");

    internal static int CurrentEpoch
    {
        get
        {
            string root = AppPaths.DataRoot;
            string path = StatePath(root);
            DateTime write = File.Exists(path) ? File.GetLastWriteTimeUtc(path) : DateTime.MinValue;
            lock (Gate)
            {
                if (cachedRoot.Equals(root, StringComparison.OrdinalIgnoreCase) && cachedWriteUtc == write) return cachedEpoch;
                cachedEpoch = ReadState(root).Epoch;
                cachedRoot = root;
                cachedWriteUtc = write;
                return cachedEpoch;
            }
        }
    }

    internal static bool AwaitingFirstImport
    {
        get { lock (Gate) return ReadState(AppPaths.DataRoot).AwaitingFirstImport; }
    }

    internal static void MarkFirstImportCompleted(string root)
    {
        string dataRoot = Path.GetFullPath(root);
        lock (Gate)
        {
            var state = ReadState(dataRoot);
            if (!state.AwaitingFirstImport) return;
            var next = state with { AwaitingFirstImport = false };
            AtomicFileStore.WriteJson(StatePath(dataRoot), next);
            cachedRoot = dataRoot;
            cachedEpoch = next.Epoch;
            cachedWriteUtc = File.GetLastWriteTimeUtc(StatePath(dataRoot));
        }
    }

    static AssessmentResetState ReadState(string root)
    {
        string path = StatePath(root);
        if (!File.Exists(path)) return new(CurrentRevision, 0, 0, null, "");
        try
        {
            var state = JsonSerializer.Deserialize<AssessmentResetState>(File.ReadAllText(path));
            if (state is { Revision: CurrentRevision, Epoch: >= 0, ResetCount: >= 0 } && state.ResetCount == state.Epoch)
                return state;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { }
        throw new InvalidDataException("Der Bewertungsreset-Status ist beschädigt. Aufbereitung hat keine alten Bewertungen zurückgesetzt.");
    }

    internal static AssessmentResetJournal Execute(string root)
    {
        string dataRoot = Path.GetFullPath(root);
        lock (Gate)
        {
            var previous = ReadState(dataRoot);
            if (previous.ResetCount != 0)
                throw new InvalidOperationException("Die einmalige Neubewertung wurde in diesem Profil bereits vorbereitet.");

            string stamp = DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N")[..8];
            string backup = Path.Combine(dataRoot, "Bewertungsreset-Sicherungen", stamp);
            string recognitionRoot = Path.Combine(dataRoot, "Erkennung");
            string assignments = Path.Combine(dataRoot, "Zuordnungen.json");
            string onlineChecks = Path.Combine(dataRoot, "OffeneOnlineprüfungen.json");
            string statePath = StatePath(dataRoot);
            Directory.CreateDirectory(backup);

            var files = new List<(string Source, string Relative)>();
            if (Directory.Exists(recognitionRoot))
                files.AddRange(Directory.EnumerateFiles(recognitionRoot, "*", SearchOption.AllDirectories)
                    .Select(path => (path, Path.Combine("Erkennung", Path.GetRelativePath(recognitionRoot, path)))));
            foreach (string path in new[] { assignments, onlineChecks, statePath,
                         Path.Combine(dataRoot, "Genre-Abgleich.json"), Path.Combine(dataRoot, "Genre-Abgleich.journal") })
                if (File.Exists(path)) files.Add((path, Path.GetFileName(path)));

            var entries = new List<string>();
            try
            {
                foreach (var file in files)
                {
                    string destination = Path.Combine(backup, file.Relative);
                    Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
                    File.Copy(file.Source, destination, false);
                    string sourceHash = Hash(file.Source), backupHash = Hash(destination);
                    if (!sourceHash.Equals(backupHash, StringComparison.Ordinal))
                        throw new IOException("Eine Sicherungskopie konnte nicht bytegenau bestätigt werden.");
                    entries.Add(file.Relative.Replace(Path.DirectorySeparatorChar, '/') + " | SHA256 " + backupHash);
                }

                var preservedEvidence = Directory.Exists(recognitionRoot)
                    ? Directory.EnumerateFiles(recognitionRoot, "*", SearchOption.AllDirectories)
                        .Where(IsReusableAudioEvidence).Select(path => Path.GetRelativePath(dataRoot, path).Replace(Path.DirectorySeparatorChar, '/')).ToArray()
                    : [];
                var journal = new AssessmentResetJournal(CurrentRevision, DateTime.UtcNow, previous.Epoch, previous.Epoch + 1,
                    ["Einstellungen.json", "Sicherungen/**", "Bibliothek.json", "Bibliothek.journal", "GainRevision"],
                    preservedEvidence, entries.ToArray());
                AtomicFileStore.WriteJson(Path.Combine(backup, "Resetjournal.json"), journal);

                foreach (string path in files.Select(file => file.Source).Where(IsResettableAssessmentFile)) File.Delete(path);
                AtomicFileStore.WriteJson(assignments, Array.Empty<object>());
                OnlineRetryJournal.Clear();

                var next = new AssessmentResetState(CurrentRevision, previous.Epoch + 1, previous.ResetCount + 1, DateTime.UtcNow, backup, true);
                AtomicFileStore.WriteJson(statePath, next);
                cachedRoot = dataRoot;
                cachedEpoch = next.Epoch;
                cachedWriteUtc = File.GetLastWriteTimeUtc(statePath);
                return journal;
            }
            catch
            {
                Restore(backup, recognitionRoot, assignments, onlineChecks, statePath, previous);
                throw;
            }
        }
    }

    static bool IsReusableAudioEvidence(string path)
    {
        string name = Path.GetFileName(path);
        return name.StartsWith("fingerabdruck-", StringComparison.OrdinalIgnoreCase) ||
            name.StartsWith("shazam-signatur-", StringComparison.OrdinalIgnoreCase);
    }

    static bool IsResettableAssessmentFile(string path) =>
        Path.GetFullPath(path).Contains(Path.Combine("Erkennung", ""), StringComparison.OrdinalIgnoreCase) && !IsReusableAudioEvidence(path) ||
        Path.GetFileName(path) is "Genre-Abgleich.json" or "Genre-Abgleich.journal";

    static void Restore(string backup, string recognitionRoot, string assignments, string onlineChecks, string statePath, AssessmentResetState previous)
    {
        string savedRecognition = Path.Combine(backup, "Erkennung");
        if (Directory.Exists(savedRecognition))
        {
            foreach (string file in Directory.EnumerateFiles(savedRecognition, "*", SearchOption.AllDirectories))
            {
                string relative = Path.GetRelativePath(savedRecognition, file);
                string destination = Path.Combine(recognitionRoot, relative);
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
                File.Copy(file, destination, true);
            }
        }
        foreach (string name in new[] { "Zuordnungen.json", "OffeneOnlineprüfungen.json", "Bewertungsreset.json", "Genre-Abgleich.json", "Genre-Abgleich.journal" })
        {
            string destination = name switch
            {
                "Zuordnungen.json" => assignments,
                "OffeneOnlineprüfungen.json" => onlineChecks,
                "Bewertungsreset.json" => statePath,
                _ => Path.Combine(Path.GetDirectoryName(statePath)!, name)
            };
            string saved = Path.Combine(backup, name);
            if (File.Exists(saved)) File.Copy(saved, destination, true);
            else if (File.Exists(destination)) File.Delete(destination);
        }
        cachedRoot = "";
        _ = ReadState(Path.GetDirectoryName(statePath)!);
    }

    static string Hash(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream));
    }
}
