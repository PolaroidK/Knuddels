using System.Text.Json;
using System.Text.Json.Serialization;
using System.IO;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Services;

/// <summary>Reads the compatible JSON format and writes it atomically.</summary>
public sealed class ConfigurationStore(string? dataDirectory = null)
{
    private const string ConfigFileName = "snippets.json";
    private const string BackupFileName = "snippets.bak.json";
    private readonly string _dataDirectory = dataDirectory ?? DefaultDataDirectory;
    private Dictionary<string, JsonElement> _unmanagedSettings = [];

    /// <summary>Programmdatenordner %LOCALAPPDATA%\de.solvex.quickkeys.</summary>
    public static string DefaultDataDirectory => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), AppIdentity.Id);

    /// <summary>Bis Version 1.0 verwendeter Ordner %LOCALAPPDATA%\KnuddelsHotkeys.</summary>
    public static string LegacyDataDirectory => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), AppIdentity.LegacyDataDirectoryName);

    public string ConfigurationPath => Path.Combine(_dataDirectory, ConfigFileName);

    public bool TryExport(string destinationPath, AppConfiguration configuration, out string error)
    {
        try
        {
            Save(configuration);
            File.Copy(ConfigurationPath, destinationPath, overwrite: true);
            error = string.Empty;
            return true;
        }
        catch (IOException exception)
        {
            error = $"Sichern fehlgeschlagen: {exception.Message}";
            return false;
        }
        catch (UnauthorizedAccessException exception)
        {
            error = $"Sichern fehlgeschlagen: {exception.Message}";
            return false;
        }
    }

    public bool TryImport(string sourcePath, out AppConfiguration configuration, out string error)
    {
        configuration = AppConfiguration.Default;
        try
        {
            var json = File.ReadAllText(sourcePath);
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("snippets", out var snippets) ||
                snippets.ValueKind != JsonValueKind.Array)
            {
                error = "Das ist keine gültige Sicherung – ‚snippets‘ fehlt.";
                return false;
            }
            var stored = JsonSerializer.Deserialize<StoredConfig>(json, JsonOptions);
            if (stored is null)
            {
                error = "Das ist keine gültige Sicherung.";
                return false;
            }
            _unmanagedSettings = stored.UnmanagedSettings is { } unmanaged
                ? new Dictionary<string, JsonElement>(unmanaged)
                : [];
            configuration = ToConfiguration(stored, AppConfiguration.Default);
            Save(configuration);
            error = string.Empty;
            return true;
        }
        catch (IOException exception)
        {
            error = $"Datei nicht lesbar: {exception.Message}";
            return false;
        }
        catch (UnauthorizedAccessException exception)
        {
            error = $"Datei nicht lesbar: {exception.Message}";
            return false;
        }
        catch (JsonException exception)
        {
            error = $"Datei nicht lesbar: {exception.Message}";
            return false;
        }
    }

    public AppConfiguration Load()
    {
        var defaults = AppConfiguration.Default;
        if (!File.Exists(ConfigurationPath))
        {
            return defaults;
        }

        try
        {
            var stored = JsonSerializer.Deserialize<StoredConfig>(File.ReadAllText(ConfigurationPath), JsonOptions);
            _unmanagedSettings = stored?.UnmanagedSettings is { } unmanaged
                ? new Dictionary<string, JsonElement>(unmanaged)
                : [];
            return stored is null ? defaults : ToConfiguration(stored, defaults);
        }
        catch (IOException)
        {
            return defaults;
        }
        catch (JsonException)
        {
            return defaults;
        }
    }

    public void Save(AppConfiguration configuration)
    {
        Directory.CreateDirectory(_dataDirectory);
        var serialized = JsonSerializer.Serialize(StoredConfig.From(configuration, _unmanagedSettings), JsonOptions);
        if (File.Exists(ConfigurationPath) && File.ReadAllText(ConfigurationPath) == serialized)
        {
            return;
        }

        var temporaryPath = ConfigurationPath + ".tmp";
        File.WriteAllText(temporaryPath, serialized);
        if (File.Exists(ConfigurationPath))
        {
            File.Copy(ConfigurationPath, Path.Combine(_dataDirectory, BackupFileName), overwrite: true);
        }
        File.Move(temporaryPath, ConfigurationPath, overwrite: true);
    }

    private static AppConfiguration ToConfiguration(StoredConfig stored, AppConfiguration defaults)
    {
        var legacyDefaults = DefaultSnippets.Create();
        var overlay = new OverlaySettings(
            stored.OverlayEnabled ?? defaults.Overlay.Enabled,
            ParseOverlayModifier(stored.OverlayHoldModifier, defaults.Overlay.NormalizedModifier),
            NonNegative(stored.OverlayDelayMilliseconds, defaults.Overlay.NormalizedDelayMilliseconds));
        var fixedModifier = overlay.NormalizedModifier;
        var defaultSnippets = legacyDefaults
            .Select(snippet => snippet with { Modifiers = fixedModifier })
            .ToArray();
        var storedSnippets = stored.Snippets ?? [];
        var byFixedId = storedSnippets
            .Where(snippet => !string.IsNullOrWhiteSpace(snippet.FixedId))
            .GroupBy(snippet => snippet.FixedId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var byLegacyHotkey = storedSnippets
            .Where(snippet => snippet.Modifiers.HasValue && snippet.VirtualKey.HasValue)
            .GroupBy(snippet => (snippet.Modifiers!.Value, snippet.VirtualKey!.Value))
            .ToDictionary(group => group.Key, group => group.First());

        var fixedSnippets = defaultSnippets.Select((defaultSnippet, index) =>
        {
            byFixedId.TryGetValue(defaultSnippet.FixedId!, out var byId);
            byLegacyHotkey.TryGetValue((legacyDefaults[index].Modifiers, legacyDefaults[index].VirtualKey), out var byHotkey);
            var value = byId ?? byHotkey;
            return value is null ? defaultSnippet : defaultSnippet with
            {
                Label = ValidText(value.Label, defaultSnippet.Label),
                Text = ValidText(value.Text, defaultSnippet.Text),
                SendEnter = FixedSendEnter(stored.UnmanagedSettings, defaultSnippet, value),
            };
        }).ToList();

        var occupied = fixedSnippets.Select(snippet => (snippet.Modifiers, snippet.VirtualKey)).ToHashSet();
        foreach (var storedSnippet in storedSnippets)
        {
            if (IsObsoleteAltB(storedSnippet) || !string.IsNullOrWhiteSpace(storedSnippet.FixedId) ||
                !storedSnippet.Modifiers.HasValue || !storedSnippet.VirtualKey.HasValue ||
                string.IsNullOrWhiteSpace(storedSnippet.Label) || string.IsNullOrWhiteSpace(storedSnippet.Text))
            {
                continue;
            }
            var hotkey = (Modifiers: storedSnippet.Modifiers.Value, VirtualKey: storedSnippet.VirtualKey.Value);
            if (!occupied.Add(hotkey))
            {
                continue;
            }
            fixedSnippets.Add(new Snippet(
                storedSnippet.Label.Trim(), hotkey.Modifiers, hotkey.VirtualKey,
                storedSnippet.Text, storedSnippet.SendEnter ?? true,
                string.Equals(storedSnippet.Method, "paste", StringComparison.Ordinal) ? SendMethod.Paste : SendMethod.Type));
        }

        var clipboardTyping = new ClipboardTypingSettings(
            stored.ClipboardTypingEnabled ?? defaults.ClipboardTyping.Enabled,
            stored.ClipboardTypingModifiers ?? defaults.ClipboardTyping.Modifiers,
            stored.ClipboardTypingVirtualKey ?? defaults.ClipboardTyping.VirtualKey,
            stored.ClipboardTypingDelayMilliseconds ?? defaults.ClipboardTyping.TypeDelayMilliseconds);
        if (!clipboardTyping.TryValidate(fixedSnippets, out _))
        {
            // Vorhandene eigene Belegungen haben bei alten oder ungültigen Importen Vorrang.
            clipboardTyping = new ClipboardTypingSettings(Enabled: false);
        }

        return new AppConfiguration(
            stored.Enabled ?? defaults.Enabled,
            stored.GuardEnabled ?? defaults.GuardEnabled,
            // Older configurations may contain manually entered title words.
            // The guard now identifies the Knuddels client itself, so those words
            // are deliberately no longer needed or trusted as an allow-list.
            [],
            new SendSettings(
                NonNegative(stored.TypeDelayMilliseconds, defaults.SendSettings.TypeDelayMilliseconds),
                NonNegative(stored.PreTypeDelayMilliseconds, defaults.SendSettings.PreTypeDelayMilliseconds),
                NonNegative(stored.PreEnterDelayMilliseconds, defaults.SendSettings.PreEnterDelayMilliseconds),
                ParseNewlineMode(stored.NewlineMode, defaults.SendSettings.NewlineMode),
                stored.RestoreClipboard ?? defaults.SendSettings.RestoreClipboard,
                stored.AppendSpace ?? defaults.SendSettings.AppendSpace),
            NonNegative(stored.RepeatGuardMilliseconds, defaults.RepeatGuardMilliseconds),
            overlay,
            fixedSnippets) { ClipboardTyping = clipboardTyping };
    }

    private static bool IsObsoleteAltB(StoredSnippet snippet) =>
        snippet.Modifiers == HotkeyNotation.Alt && snippet.VirtualKey == 'B';

    private static int NonNegative(int? value, int fallback) => value is >= 0 ? value.Value : fallback;

    private static string ValidText(string? value, string fallback) =>
        string.IsNullOrWhiteSpace(value) ? fallback : value;

    private static NewlineMode ParseNewlineMode(string? value, NewlineMode fallback) => value switch
    {
        "enter" => NewlineMode.Enter,
        "shift_enter" => NewlineMode.ShiftEnter,
        "space" => NewlineMode.Space,
        _ => fallback,
    };

    private static uint ParseOverlayModifier(string? value, uint fallback)
    {
        return value switch
        {
            "ctrl" => 0x0002,
            "shift" => 0x0004,
            "win" => 0x0008,
            "alt" => 0x0001,
            _ => fallback,
        };
    }

    private static string OverlayModifierText(uint modifier) => modifier switch
    {
        HotkeyNotation.Control => "ctrl",
        HotkeyNotation.Shift => "shift",
        HotkeyNotation.Windows => "win",
        _ => "alt",
    };

    private static bool FixedSendEnter(
        IReadOnlyDictionary<string, JsonElement>? unmanagedSettings,
        Snippet defaultSnippet,
        StoredSnippet storedSnippet)
    {
        var key = $"send_enter_{defaultSnippet.FixedId}";
        if (unmanagedSettings?.TryGetValue(key, out var configured) == true &&
            configured.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            return configured.GetBoolean();
        }
        return storedSnippet.SendEnter ?? defaultSnippet.SendEnter;
    }

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private sealed class StoredConfig
    {
        [JsonPropertyName("enabled")] public bool? Enabled { get; init; }
        [JsonPropertyName("guard_enabled")] public bool? GuardEnabled { get; init; }
        [JsonPropertyName("guard_keywords")] public List<string>? GuardKeywords { get; init; }
        [JsonPropertyName("type_delay_ms")] public int? TypeDelayMilliseconds { get; init; }
        [JsonPropertyName("pre_type_delay_ms")] public int? PreTypeDelayMilliseconds { get; init; }
        [JsonPropertyName("pre_enter_delay_ms")] public int? PreEnterDelayMilliseconds { get; init; }
        [JsonPropertyName("newline_mode")] public string? NewlineMode { get; init; }
        [JsonPropertyName("restore_clipboard")] public bool? RestoreClipboard { get; init; }
        [JsonPropertyName("append_space")] public bool? AppendSpace { get; init; }
        [JsonPropertyName("repeat_guard_ms")] public int? RepeatGuardMilliseconds { get; init; }
        [JsonPropertyName("overlay_enabled")] public bool? OverlayEnabled { get; init; }
        [JsonPropertyName("overlay_hold_mods")] public string? OverlayHoldModifier { get; init; }
        [JsonPropertyName("overlay_delay_ms")] public int? OverlayDelayMilliseconds { get; init; }
        [JsonPropertyName("clipboard_typing_enabled")] public bool? ClipboardTypingEnabled { get; init; }
        [JsonPropertyName("clipboard_typing_mods")] public uint? ClipboardTypingModifiers { get; init; }
        [JsonPropertyName("clipboard_typing_vk")] public uint? ClipboardTypingVirtualKey { get; init; }
        [JsonPropertyName("clipboard_typing_delay_ms")] public int? ClipboardTypingDelayMilliseconds { get; init; }
        [JsonPropertyName("snippets")] public List<StoredSnippet>? Snippets { get; init; }

        [JsonExtensionData] public Dictionary<string, JsonElement>? UnmanagedSettings { get; init; }

        public static StoredConfig From(
            AppConfiguration config,
            IReadOnlyDictionary<string, JsonElement> unmanagedSettings)
        {
            var preserved = new Dictionary<string, JsonElement>(unmanagedSettings);
            foreach (var snippet in config.Snippets.Where(snippet => snippet.FixedId is not null))
            {
                preserved[$"send_enter_{snippet.FixedId}"] = JsonSerializer.SerializeToElement(snippet.SendEnter);
            }
            return new StoredConfig
            {
                Enabled = config.Enabled,
                GuardEnabled = config.GuardEnabled,
                GuardKeywords = config.GuardKeywords.ToList(),
                TypeDelayMilliseconds = config.SendSettings.TypeDelayMilliseconds,
                PreTypeDelayMilliseconds = config.SendSettings.PreTypeDelayMilliseconds,
                PreEnterDelayMilliseconds = config.SendSettings.PreEnterDelayMilliseconds,
                NewlineMode = config.SendSettings.NewlineMode switch
                {
                    global::KnuddelsHotkeys.Core.NewlineMode.Enter => "enter",
                    global::KnuddelsHotkeys.Core.NewlineMode.ShiftEnter => "shift_enter",
                    global::KnuddelsHotkeys.Core.NewlineMode.Space => "space",
                    _ => throw new ArgumentOutOfRangeException(),
                },
                RestoreClipboard = config.SendSettings.RestoreClipboard,
                AppendSpace = config.SendSettings.AppendSpace,
                RepeatGuardMilliseconds = config.RepeatGuardMilliseconds,
                OverlayEnabled = config.Overlay.Enabled,
                OverlayHoldModifier = OverlayModifierText(config.Overlay.NormalizedModifier),
                OverlayDelayMilliseconds = config.Overlay.NormalizedDelayMilliseconds,
                ClipboardTypingEnabled = config.ClipboardTyping.Enabled,
                ClipboardTypingModifiers = config.ClipboardTyping.Modifiers,
                ClipboardTypingVirtualKey = config.ClipboardTyping.VirtualKey,
                ClipboardTypingDelayMilliseconds = config.ClipboardTyping.TypeDelayMilliseconds,
                Snippets = config.Snippets.Select(StoredSnippet.From).ToList(),
                UnmanagedSettings = preserved,
            };
        }
    }

    private sealed class StoredSnippet
    {
        [JsonPropertyName("label")] public string? Label { get; init; }
        [JsonPropertyName("mods")] public uint? Modifiers { get; init; }
        [JsonPropertyName("vk")] public uint? VirtualKey { get; init; }
        [JsonPropertyName("text")] public string? Text { get; init; }
        [JsonPropertyName("send_enter")] public bool? SendEnter { get; init; }
        [JsonPropertyName("method")] public string? Method { get; init; }
        [JsonPropertyName("fixed_id")] public string? FixedId { get; init; }

        public static StoredSnippet From(Snippet snippet) => new()
        {
            Label = snippet.Label,
            Modifiers = snippet.Modifiers,
            VirtualKey = snippet.VirtualKey,
            Text = snippet.Text,
            SendEnter = snippet.SendEnter,
            Method = snippet.Method == SendMethod.Paste ? "paste" : "type",
            FixedId = snippet.FixedId,
        };
    }
}
