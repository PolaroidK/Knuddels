using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.QuickKeys)]
public sealed class SnippetCatalogTests
{
    [Fact]
    public void FixedSnippetUpdateCannotChangeItsHotkey()
    {
        var original = DefaultSnippets.Create()[0];
        var catalog = new SnippetCatalog([original]);

        var updated = original with { Label = "Neu", Text = "Text", Modifiers = HotkeyNotation.Control, VirtualKey = 'X' };

        Assert.True(catalog.TryUpdate(original, updated, out var error), error);
        Assert.Equal(original.Modifiers, catalog.Items[0].Modifiers);
        Assert.Equal(original.VirtualKey, catalog.Items[0].VirtualKey);
        Assert.Equal("Neu", catalog.Items[0].Label);
    }

    [Fact]
    public void CustomHotkeyMustBeUnique()
    {
        var existing = new Snippet("Vorhanden", HotkeyNotation.Alt, 'Q', "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([existing]);

        var accepted = catalog.TryAdd(existing with { Label = "Doppelt" }, out var error);

        Assert.False(accepted);
        Assert.Contains("bereits belegt", error);
    }

    [Fact]
    public void FixedSnippetCannotBeDeleted()
    {
        var snippet = DefaultSnippets.Create()[0];
        var catalog = new SnippetCatalog([snippet]);

        Assert.False(catalog.TryRemove(snippet, out var error));
        Assert.Contains("nicht gelöscht", error);
    }

    [Fact]
    public void HotkeyNotationParsesModifierCombinationsAndVirtualKeys()
    {
        Assert.True(HotkeyNotation.TryParseModifiers("Strg+Shift", out var modifiers));
        Assert.Equal(HotkeyNotation.Control | HotkeyNotation.Shift, modifiers);
        Assert.True(HotkeyNotation.TryParseVirtualKey("0xBC", out var key));
        Assert.Equal(0xBCu, key);
        Assert.Equal("Alt+,", HotkeyNotation.Format(HotkeyNotation.Alt, key));
    }

    [Fact]
    public void FixedModifierChangesAllFixedQuickkeysButNotCustomOnes()
    {
        var fixedSnippet = DefaultSnippets.Create()[0];
        var custom = new Snippet("Eigener", HotkeyNotation.Alt, 'Q', "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([fixedSnippet, custom]);

        Assert.True(catalog.TrySetFixedModifier(HotkeyNotation.Control, out var error), error);
        Assert.Equal(HotkeyNotation.Control, catalog.Items[0].Modifiers);
        Assert.Equal(HotkeyNotation.Alt, catalog.Items[1].Modifiers);
    }

    [Fact]
    public void FixedModifierRejectsCollisionWithCustomQuickkey()
    {
        var fixedSnippet = DefaultSnippets.Create()[0];
        var custom = new Snippet("Eigener", HotkeyNotation.Control, fixedSnippet.VirtualKey, "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([fixedSnippet, custom]);

        Assert.False(catalog.TrySetFixedModifier(HotkeyNotation.Control, out var error));
        Assert.Contains("bereits", error);
    }
}
