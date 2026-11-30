using System.IO;
using System.Globalization;
using System.Text.Json;

namespace MyChannelDeploy.Core;

/// <summary>
/// A bounded, local-only activity history. Entries deliberately contain no
/// password, host, FTP path, or absolute local path.
/// </summary>
public sealed class ActivityLogStore
{
    private const long MaximumBytes = 1024 * 1024;
    private static readonly JsonSerializerOptions SerializerOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public static string DefaultPath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MyChannel Deploy",
        "activity.log");

    private readonly string _path;

    public ActivityLogStore(string? path = null)
    {
        _path = path ?? DefaultPath;
    }

    public void Append(string deployment, IEnumerable<PlannedAction> actions, bool succeeded)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(deployment);
        ArgumentNullException.ThrowIfNull(actions);
        var entry = new ActivityEntry(DateTimeOffset.Now, Sanitize(deployment), Summarize(actions), succeeded ? "Erfolgreich" : "Fehler");
        var directory = Path.GetDirectoryName(_path) ?? throw new InvalidOperationException("Ungültiger Aktivitätsprotokollpfad.");
        Directory.CreateDirectory(directory);
        RotateIfNeeded();
        File.AppendAllText(_path, JsonSerializer.Serialize(entry, SerializerOptions) + Environment.NewLine);
    }

    public IReadOnlyList<ActivityEntry> ReadRecent(string? deployment = null, int limit = 25)
    {
        return ReadEntries(deployment, limit, static _ => true);
    }

    /// <summary>
    /// Reads local activity for one calendar day in the user's local time.
    /// The dashboard deliberately uses this instead of carrying yesterday's
    /// compact status list into a new day.
    /// </summary>
    public IReadOnlyList<ActivityEntry> ReadForDay(DateTime day, string? deployment = null, int limit = 25)
    {
        var localDay = day.Date;
        return ReadEntries(deployment, limit, entry => entry.At.LocalDateTime.Date == localDay);
    }

    private IReadOnlyList<ActivityEntry> ReadEntries(string? deployment, int limit, Func<ActivityEntry, bool> includes)
    {
        if (limit <= 0 || !File.Exists(_path))
        {
            return [];
        }

        var entries = new List<ActivityEntry>();
        foreach (var line in File.ReadLines(_path))
        {
            try
            {
                var entry = ReadEntry(line);
                if (entry is not null && includes(entry) && (deployment is null || string.Equals(entry.Deployment, deployment, StringComparison.OrdinalIgnoreCase)))
                {
                    entries.Add(entry);
                }
            }
            catch (JsonException)
            {
                // A partial line after an interrupted process is ignored.
            }
        }

        return entries.OrderByDescending(entry => entry.At).Take(limit).ToList();
    }

    private static ActivityEntry? ReadEntry(string line)
    {
        using var document = JsonDocument.Parse(line);
        var root = document.RootElement;
        if (root.TryGetProperty("at", out _))
        {
            return JsonSerializer.Deserialize<ActivityEntry>(line, SerializerOptions);
        }

        // Python releases stored history as { time, deployment, status, summary }.
        // Keep that local history readable after the WPF migration.
        if (!root.TryGetProperty("time", out var time) || !root.TryGetProperty("deployment", out var deployment) ||
            !root.TryGetProperty("status", out var status) || !root.TryGetProperty("summary", out var summary))
        {
            return null;
        }

        if (!DateTime.TryParseExact(time.GetString(), "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var timestamp))
        {
            return null;
        }

        return new ActivityEntry(
            new DateTimeOffset(DateTime.SpecifyKind(timestamp, DateTimeKind.Local)),
            Sanitize(deployment.GetString() ?? string.Empty),
            Sanitize(summary.GetString() ?? string.Empty),
            Sanitize(status.GetString() ?? string.Empty));
    }

    private void RotateIfNeeded()
    {
        var file = new FileInfo(_path);
        if (!file.Exists || file.Length <= MaximumBytes)
        {
            return;
        }

        File.Move(_path, _path + ".1", overwrite: true);
    }

    private static string Summarize(IEnumerable<PlannedAction> actions)
    {
        var items = actions.ToList();
        var parts = new List<string>();
        AddCount(parts, "Hochgeladen", items, PlannedOperation.Upload);
        AddCount(parts, "Ordner angelegt", items, PlannedOperation.CreateDirectory);
        AddCount(parts, "Dateien entfernt", items, PlannedOperation.DeleteFile);
        AddCount(parts, "Ordner entfernt", items, PlannedOperation.DeleteDirectory);
        return parts.Count == 0 ? "Alles aktuell" : string.Join(" · ", parts);
    }

    private static void AddCount(List<string> parts, string label, List<PlannedAction> actions, PlannedOperation operation)
    {
        var count = actions.Count(action => action.Operation == operation);
        if (count > 0)
        {
            parts.Add($"{label}: {count}");
        }
    }

    private static string Sanitize(string value) => value.Replace("\r", " ", StringComparison.Ordinal).Replace("\n", " ", StringComparison.Ordinal).Trim();
}

public sealed record ActivityEntry(DateTimeOffset At, string Deployment, string Summary, string Outcome);
