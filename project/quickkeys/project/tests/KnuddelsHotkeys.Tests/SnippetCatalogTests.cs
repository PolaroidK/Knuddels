using KnuddelsHotkeys.Core;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class SnippetCatalogTests
{
    [TestMethod]
    public void FixedSnippetUpdateCannotChangeItsHotkey()
    {
        var original = DefaultSnippets.Create()[0];
        var catalog = new SnippetCatalog([original]);

        var updated = original with { Label = "Neu", Text = "Text", Modifiers = HotkeyNotation.Control, VirtualKey = 'X' };

        Assert.IsTrue(catalog.TryUpdate(original, updated, out var error), error);
        Assert.AreEqual(original.Modifiers, catalog.Items[0].Modifiers);
        Assert.AreEqual(original.VirtualKey, catalog.Items[0].VirtualKey);
        Assert.AreEqual("Neu", catalog.Items[0].Label);
    }

    [TestMethod]
    public void CustomHotkeyMustBeUnique()
    {
        var existing = new Snippet("Vorhanden", HotkeyNotation.Alt, 'Q', "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([existing]);

        var accepted = catalog.TryAdd(existing with { Label = "Doppelt" }, out var error);

        Assert.IsFalse(accepted);
        StringAssert.Contains(error, "bereits belegt");
    }

    [TestMethod]
    public void FixedSnippetCannotBeDeleted()
    {
        var snippet = DefaultSnippets.Create()[0];
        var catalog = new SnippetCatalog([snippet]);

        Assert.IsFalse(catalog.TryRemove(snippet, out var error));
        StringAssert.Contains(error, "nicht gelöscht");
    }

    [TestMethod]
    public void HotkeyNotationParsesModifierCombinationsAndVirtualKeys()
    {
        Assert.IsTrue(HotkeyNotation.TryParseModifiers("Strg+Shift", out var modifiers));
        Assert.AreEqual(HotkeyNotation.Control | HotkeyNotation.Shift, modifiers);
        Assert.IsTrue(HotkeyNotation.TryParseVirtualKey("0xBC", out var key));
        Assert.AreEqual(0xBCu, key);
        Assert.AreEqual("Alt+,", HotkeyNotation.Format(HotkeyNotation.Alt, key));
    }

    [TestMethod]
    public void FixedModifierChangesAllFixedQuickkeysButNotCustomOnes()
    {
        var fixedSnippet = DefaultSnippets.Create()[0];
        var custom = new Snippet("Eigener", HotkeyNotation.Alt, 'Q', "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([fixedSnippet, custom]);

        Assert.IsTrue(catalog.TrySetFixedModifier(HotkeyNotation.Control, out var error), error);
        Assert.AreEqual(HotkeyNotation.Control, catalog.Items[0].Modifiers);
        Assert.AreEqual(HotkeyNotation.Alt, catalog.Items[1].Modifiers);
    }

    [TestMethod]
    public void FixedModifierRejectsCollisionWithCustomQuickkey()
    {
        var fixedSnippet = DefaultSnippets.Create()[0];
        var custom = new Snippet("Eigener", HotkeyNotation.Control, fixedSnippet.VirtualKey, "Text", false, SendMethod.Type);
        var catalog = new SnippetCatalog([fixedSnippet, custom]);

        Assert.IsFalse(catalog.TrySetFixedModifier(HotkeyNotation.Control, out var error));
        StringAssert.Contains(error, "bereits");
    }
}
