using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class ConfigurationStoreTests
{
    [TestMethod]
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
        Assert.IsTrue(store.TryExport(backup, config, out var error), error);
        Assert.AreEqual(config.ClipboardTyping, store.Load().ClipboardTyping);
        Assert.IsTrue(store.TryImport(backup, out var imported, out error), error);
        Assert.AreEqual(config.ClipboardTyping, imported.ClipboardTyping);
        Assert.IsFalse(File.ReadAllText(backup).Contains("/macro warn:", StringComparison.Ordinal));
    }

    [TestMethod]
    public void LegacyClipboardHotkeyCollisionPreservesExistingSnippetAndDisablesHelper()
    {
        using var directory = new TemporaryDirectory();
        File.WriteAllText(Path.Combine(directory.Path, "snippets.json"), """
            {"snippets":[{"label":"Eigene Belegung","mods":1,"vk":45,"text":"Eigener Text"}]}
            """);
        var loaded = new ConfigurationStore(directory.Path).Load();
        Assert.IsFalse(loaded.ClipboardTyping.Enabled);
        Assert.IsTrue(loaded.Snippets.Any(item => item.Label == "Eigene Belegung" && item.VirtualKey == 45));
    }

    [TestMethod]
    public void LegacyConfigurationUsesDefaultHelperAndInvalidSettingDisablesIt()
    {
        using var directory = new TemporaryDirectory();
        var path = Path.Combine(directory.Path, "snippets.json");
        File.WriteAllText(path, """{"snippets":[]}""");
        Assert.AreEqual(new ClipboardTypingSettings(), new ConfigurationStore(directory.Path).Load().ClipboardTyping);
        File.WriteAllText(path, """{"clipboard_typing_delay_ms":-1,"snippets":[]}""");
        Assert.IsFalse(new ConfigurationStore(directory.Path).Load().ClipboardTyping.Enabled);
    }

    [TestMethod]
    public void Load_InvalidFileUsesSafeDefaults()
    {
        using var directory = new TemporaryDirectory();
        File.WriteAllText(Path.Combine(directory.Path, "snippets.json"), "not json");

        var configuration = new ConfigurationStore(directory.Path).Load();

        Assert.IsTrue(configuration.Enabled);
        Assert.IsTrue(configuration.GuardEnabled);
        Assert.AreEqual(12, configuration.Snippets.Count);
    }

    [TestMethod]
    public void Save_KeepsPreviousVersionAsBackup()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        store.Save(AppConfiguration.Default);

        store.Save(AppConfiguration.Default with { Enabled = false });

        var backup = File.ReadAllText(Path.Combine(directory.Path, "snippets.bak.json"));
        StringAssert.Contains(backup, "\"enabled\": true");
        Assert.IsFalse(store.Load().Enabled);
    }

    [TestMethod]
    public void Defaults_UseStableFixedIdentifiers()
    {
        var first = DefaultSnippets.Create();
        var second = DefaultSnippets.Create();

        CollectionAssert.AreEqual(first.Select(snippet => snippet.FixedId).ToArray(),
            second.Select(snippet => snippet.FixedId).ToArray());
    }

    [TestMethod]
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
        StringAssert.Contains(saved, "\"overlay_hold_mods\": \"ctrl\"");
        StringAssert.Contains(saved, "\"repeat_guard_ms\": 900");
        Assert.AreEqual(2u, store.Load().Snippets[0].Modifiers);
        Assert.IsTrue(store.Load().Overlay.Enabled);
        Assert.AreEqual(HotkeyNotation.Control, store.Load().Overlay.NormalizedModifier);
    }

    [TestMethod]
    public void Save_PersistsChangedEnterSettingForFixedSnippet()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        var loaded = store.Load();
        var changedSnippets = loaded.Snippets.Select((snippet, index) =>
            index == 0 ? snippet with { SendEnter = true } : snippet).ToArray();

        store.Save(loaded with { Snippets = changedSnippets });

        Assert.IsTrue(new ConfigurationStore(directory.Path).Load().Snippets[0].SendEnter);
    }

    [TestMethod]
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

        Assert.IsFalse(snippets.Any(snippet => snippet.VirtualKey == 'B'));
        Assert.AreEqual("Admin-Zeit", snippets.Single(snippet => snippet.VirtualKey == 'Z').Label);
    }

    [TestMethod]
    public void Import_ValidatesBackupAndKeepsPreviousConfigurationAsBackup()
    {
        using var directory = new TemporaryDirectory();
        var store = new ConfigurationStore(directory.Path);
        store.Save(AppConfiguration.Default);
        var source = Path.Combine(directory.Path, "import.json");
        File.WriteAllText(source, """{"enabled":false,"overlay_hold_mods":"shift","snippets":[]}""");

        Assert.IsTrue(store.TryImport(source, out var imported, out var error), error);

        Assert.IsFalse(imported.Enabled);
        Assert.AreEqual(HotkeyNotation.Shift, imported.Overlay.NormalizedModifier);
        StringAssert.Contains(File.ReadAllText(Path.Combine(directory.Path, "snippets.bak.json")), "\"enabled\": true");
    }

    [TestMethod]
    public void Import_RejectsFileWithoutSnippetList()
    {
        using var directory = new TemporaryDirectory();
        var source = Path.Combine(directory.Path, "invalid.json");
        File.WriteAllText(source, "{}");

        Assert.IsFalse(new ConfigurationStore(directory.Path).TryImport(source, out _, out var error));

        StringAssert.Contains(error, "snippets");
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
                if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true" &&
                    Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT") == "github-hosted")
                    Directory.Delete(target, recursive: true);
                else
                    Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(target,
                        Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs,
                        Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
            }
        }
    }
}
