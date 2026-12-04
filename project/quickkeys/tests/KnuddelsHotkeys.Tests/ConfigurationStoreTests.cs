using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class ConfigurationStoreTests
{
    [Fact]
    public void ClipboardTypingSettingsRoundTripThroughExportAndImport()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        var config = AppConfiguration.Default with
        {
            ClipboardTyping = new(Enabled: true, Modifiers: HotkeyNotation.Control | HotkeyNotation.Shift,
                VirtualKey: 0x2D, TypeDelayMilliseconds: 17),
        };
        var backup = Path.Combine(directory.Path, "export.json");
        Assert.True(store.TryExport(backup, config, out var error), error);
        Assert.Equal(config.ClipboardTyping, store.Load().ClipboardTyping);
        Assert.True(store.TryImport(backup, out var imported, out error), error);
        Assert.Equal(config.ClipboardTyping, imported.ClipboardTyping);
        Assert.False(File.ReadAllText(backup).Contains("/macro warn:", StringComparison.Ordinal));
    }

    [Fact]
    public void LegacyClipboardHotkeyCollisionPreservesExistingSnippetAndDisablesHelper()
    {
        using var directory = new TemporaryDirectory();
        File.WriteAllText(Path.Combine(directory.Path, "snippets.json"), """
            {"snippets":[{"label":"Eigene Belegung","mods":1,"vk":45,"text":"Eigener Text"}]}
            """);
        var loaded = new ConfigurationStore(directory.Path).Load();
        Assert.False(loaded.ClipboardTyping.Enabled);
        Assert.Contains(loaded.Snippets, item => item.Label == "Eigene Belegung" && item.VirtualKey == 45);
    }

    [Fact]
    public void LegacyConfigurationUsesDefaultHelperAndInvalidSettingDisablesIt()
    {
        using var directory = new TemporaryDirectory();
        var path = Path.Combine(directory.Path, "snippets.json");
        File.WriteAllText(path, """{"snippets":[]}""");
        Assert.Equal(new ClipboardTypingSettings(), new ConfigurationStore(directory.Path).Load().ClipboardTyping);
        File.WriteAllText(path, """{"clipboard_typing_delay_ms":-1,"snippets":[]}""");
        Assert.False(new ConfigurationStore(directory.Path).Load().ClipboardTyping.Enabled);
    }

    [Fact]
    public void Load_InvalidFileUsesSafeDefaults()
    {
        using var directory = new TemporaryDirectory();
        File.WriteAllText(Path.Combine(directory.Path, "snippets.json"), "not json");

        var configuration = new ConfigurationStore(directory.Path).Load();

        Assert.True(configuration.Enabled);
        Assert.True(configuration.GuardEnabled);
        Assert.Equal(12, configuration.Snippets.Count);
    }

    [Fact]
    public void Save_KeepsPreviousVersionAsBackup()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        store.Save(AppConfiguration.Default);

        store.Save(AppConfiguration.Default with { Enabled = false });

        var backup = File.ReadAllText(Path.Combine(directory.Path, "snippets.bak.json"));
        Assert.Contains("\"enabled\": true", backup);
        Assert.False(store.Load().Enabled);
    }

    [Fact]
    public void Defaults_UseStableFixedIdentifiers()
    {
        var first = DefaultSnippets.Create();
        var second = DefaultSnippets.Create();

        Assert.Equal(first.Select(snippet => snippet.FixedId).ToArray(), second.Select(snippet => snippet.FixedId).ToArray());
    }

    [Fact]
    public void LoadAndSave_PreservesOverlaySettingsAndAppliesTheirModifierToFixedKeys()
    {
        using var directory = new TemporaryDirectory();
        var path = Path.Combine(directory.Path, "snippets.json");
        File.WriteAllText(path, """
            {"overlay_hold_mods":"ctrl","repeat_guard_ms":900,"snippets":[]}
            """);
        var store = new ConfigurationStore(directory.Path);

        var loaded = store.Load();
        store.Save(loaded);

        var saved = File.ReadAllText(path);
        Assert.Contains("\"overlay_hold_mods\": \"ctrl\"", saved);
        Assert.Contains("\"repeat_guard_ms\": 900", saved);
        Assert.Equal(2u, store.Load().Snippets[0].Modifiers);
        Assert.True(store.Load().Overlay.Enabled);
        Assert.Equal(HotkeyNotation.Control, store.Load().Overlay.NormalizedModifier);
    }

    [Fact]
    public void Save_PersistsChangedEnterSettingForFixedSnippet()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        var loaded = store.Load();
        var changedSnippets = loaded.Snippets.Select((snippet, index) =>
            index == 0 ? snippet with { SendEnter = true } : snippet).ToArray();

        store.Save(loaded with { Snippets = changedSnippets });

        Assert.True(new ConfigurationStore(directory.Path).Load().Snippets[0].SendEnter);
    }

    [Fact]
    public void Load_RemovesObsoleteAltBAndDoesNotReinterpretItAsAdminTime()
    {
        using var directory = new TemporaryDirectory();
        File.WriteAllText(Path.Combine(directory.Path, "snippets.json"), """
            {"snippets":[
              {"label":"Rücksprache","mods":1,"vk":66,"text":"alt","fixed_id":"fixed-10"},
              {"label":"Alte B-Belegung","mods":1,"vk":66,"text":"alt"},
              {"label":"Admin-Zeit","mods":1,"vk":90,"text":"/admin ?time","fixed_id":"fixed-11"}
            ]}
            """);

        var snippets = new ConfigurationStore(directory.Path).Load().Snippets;

        Assert.DoesNotContain(snippets, snippet => snippet.VirtualKey == 'B');
        Assert.Equal("Admin-Zeit", snippets.Single(snippet => snippet.VirtualKey == 'Z').Label);
    }

    [Fact]
    public void Import_ValidatesBackupAndKeepsPreviousConfigurationAsBackup()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        store.Save(AppConfiguration.Default);
        var source = Path.Combine(directory.Path, "import.json");
        File.WriteAllText(source, """{"enabled":false,"overlay_hold_mods":"shift","snippets":[]}""");

        Assert.True(store.TryImport(source, out var imported, out var error), error);

        Assert.False(imported.Enabled);
        Assert.Equal(HotkeyNotation.Shift, imported.Overlay.NormalizedModifier);
        Assert.Contains("\"enabled\": true", File.ReadAllText(Path.Combine(directory.Path, "snippets.bak.json")));
    }

    [Fact]
    public void Import_RejectsFileWithoutSnippetList()
    {
        using var directory = new TemporaryDirectory();
        var source = Path.Combine(directory.Path, "invalid.json");
        File.WriteAllText(source, "{}");

        Assert.False(new ConfigurationStore(directory.Path).TryImport(source, out _, out var error));

        Assert.Contains("snippets", error);
    }

    private sealed class TemporaryDirectory : IDisposable
    {
        private readonly string _parent;

        public TemporaryDirectory()
        {
            _parent = System.IO.Path.GetFullPath(System.IO.Path.Combine(
                System.IO.Path.GetTempPath(), "KnuddelsHotkeys.Tests"));
            Path = System.IO.Path.Combine(_parent, Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(Path);
        }

        public string Path { get; }

        public void Dispose()
        {
            var target = System.IO.Path.GetFullPath(Path);
            if (Directory.Exists(target) &&
                string.Equals(System.IO.Path.GetDirectoryName(target), _parent,
                    StringComparison.OrdinalIgnoreCase))
            {
                if ((new DirectoryInfo(target).Attributes & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("Keine Verknüpfung als Prüfverzeichnis bereinigen.");
                // Eigene Prüfverzeichnisse werden direkt gelöscht; ein Papierkorb ist nicht erforderlich.
                Directory.Delete(target, recursive: true);
            }
        }
    }
}
