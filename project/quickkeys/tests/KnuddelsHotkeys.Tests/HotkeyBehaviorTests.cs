using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;
using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using System.Runtime.InteropServices;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class HotkeyBehaviorTests
{
    [TestMethod]
    public void NativeInputStructHasTheWindowsRequiredSize()
    {
        var expectedSize = IntPtr.Size == 8 ? 40 : 28;

        Assert.AreEqual(expectedSize, Marshal.SizeOf<NativeMethods.Input>());
        Assert.AreEqual(IntPtr.Size == 8 ? 72 : 48, Marshal.SizeOf<NativeMethods.GuiThreadInfo>());
    }

    [TestMethod]
    public void NumericAltHotkeyGetsNumpadAlias()
    {
        var snippet = new Snippet("Hinweis", HotkeyNotation.Alt, '3', "Text", false, SendMethod.Type);

        var registrations = HotkeyRegistrations.Expand([snippet]);

        Assert.AreEqual(2, registrations.Count);
        Assert.AreEqual(0x63u, registrations[1].VirtualKey);
    }

    [TestMethod]
    public void FixedQuickkeysKeepAllNumericAndNumpadRegistrationsWithoutAltB()
    {
        var snippets = DefaultSnippets.Create();
        var registrations = HotkeyRegistrations.Expand(snippets);

        Assert.AreEqual(12, snippets.Count);
        Assert.IsFalse(snippets.Any(snippet => snippet.VirtualKey == 'B'));
        Assert.AreEqual(22, registrations.Count);
        CollectionAssert.AreEqual(Enumerable.Range(0, 10).Select(value => (uint)('0' + value)).ToArray(),
            snippets.Take(10).Select(snippet => snippet.VirtualKey).ToArray());
    }

    [TestMethod]
    public void NonNumericOrNonAltHotkeyGetsNoNumpadAlias()
    {
        var letter = new Snippet("A", HotkeyNotation.Alt, 'A', "Text", false, SendMethod.Type);
        var controlDigit = new Snippet("1", HotkeyNotation.Control, '1', "Text", false, SendMethod.Type);

        Assert.AreEqual(1, HotkeyRegistrations.Expand([letter]).Count);
        Assert.AreEqual(1, HotkeyRegistrations.Expand([controlDigit]).Count);
    }

    [TestMethod]
    public void WindowGuard_AcceptsKnuddelsChannelTitleOnlyWithKnuddelsRuntime()
    {
        var knuddels = new TargetWindow((nint)1, "Channel: Hall of Games, Nick: Chip und Chap",
            @"C:\Users\alexk\Knuddels-Stapp\CommonFiles\Java\bin\javaw.exe", 10,
            System.Drawing.Rectangle.Empty);
        var unrelated = knuddels with { ProcessPath = @"C:\Program Files\Java\bin\javaw.exe" };

        Assert.IsTrue(WindowGuard.IsAllowed(knuddels, enabled: true));
        Assert.IsFalse(WindowGuard.IsAllowed(unrelated, enabled: true));
    }

    [TestMethod]
    public void WindowGuard_AcceptsBothJavaLaunchersInKnuddelsInstallations()
    {
        var java = new TargetWindow((nint)1, "Channel: Hall of Games, Nick: Chip und Chap",
            @"C:\Program Files\Knuddels\runtime\bin\java.exe", 10,
            System.Drawing.Rectangle.Empty);
        var unrelatedJava = java with
        {
            ProcessPath = @"C:\Program Files\Java\bin\java.exe",
        };

        Assert.IsTrue(WindowGuard.IsAllowed(java, enabled: true));
        Assert.IsFalse(WindowGuard.IsAllowed(unrelatedJava, enabled: true));
    }

    [TestMethod]
    public void OverlayAcceptsEveryExternalActiveWindow()
    {
        var activeProgram = new TargetWindow((nint)5, "Editor", @"C:\Tools\Editor.exe", 42,
            System.Drawing.Rectangle.Empty);

        Assert.IsTrue(OverlayController.IsEligibleTarget(activeProgram, ownProcessId: 1));
        Assert.IsFalse(OverlayController.IsEligibleTarget(activeProgram with { Handle = nint.Zero }, ownProcessId: 1));
        Assert.IsFalse(OverlayController.IsEligibleTarget(activeProgram with { ProcessId = 1 }, ownProcessId: 1));
    }

    [TestMethod]
    public void RepeatGuardSkipsOnlyImmediateRepeatOfSameSnippet()
    {
        var now = 1000L;
        var guard = new RepeatGuard(() => now);
        var first = new Snippet("A", HotkeyNotation.Alt, 'A', "A", false, SendMethod.Type);
        var second = first with { Label = "B", VirtualKey = 'B' };

        Assert.IsFalse(guard.ShouldSkip(first, 500));
        now += 100;
        Assert.IsTrue(guard.ShouldSkip(first, 500));
        Assert.IsFalse(guard.ShouldSkip(second, 500));
    }

    [TestMethod]
    public void RepeatGuardCanBeDisabled()
    {
        var guard = new RepeatGuard(() => 1);
        var snippet = new Snippet("A", HotkeyNotation.Alt, 'A', "A", false, SendMethod.Type);

        Assert.IsFalse(guard.ShouldSkip(snippet, 0));
        Assert.IsFalse(guard.ShouldSkip(snippet, 0));
    }

    [TestMethod]
    public void OverlayAppearsOnlyAfterConfiguredHoldDurationAndResetsWhenDenied()
    {
        var trigger = new OverlayHoldTrigger();

        Assert.IsFalse(trigger.Update(100, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.IsFalse(trigger.Update(349, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.IsTrue(trigger.Update(350, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.IsFalse(trigger.Update(360, modifierHeld: true, allowed: false, delayMilliseconds: 250));
        Assert.IsFalse(trigger.Update(400, modifierHeld: true, allowed: true, delayMilliseconds: 250));
    }

    [TestMethod]
    public void OverlayDetectsEitherPhysicalAltKey()
    {
        var leftAlt = new RecordingKeyState(0xA4);
        var rightAlt = new RecordingKeyState(0xA5);

        Assert.IsTrue(ModifierHoldState.IsHeld(HotkeyNotation.Alt, leftAlt));
        Assert.IsTrue(ModifierHoldState.IsHeld(HotkeyNotation.Alt, rightAlt));
    }

    [TestMethod]
    public void OverlayRowsAreShortNamedAndLimited()
    {
        var snippets = Enumerable.Range(0, OverlayRows.MaximumRows + 1)
            .Select(index => new Snippet(index == 0 ? " " : $"Eintrag {index}",
                HotkeyNotation.Alt, (uint)('A' + index), "Text", false, SendMethod.Type));

        var rows = OverlayRows.Create(snippets);

        Assert.AreEqual(OverlayRows.MaximumRows, rows.Count);
        Assert.AreEqual("(ohne Namen)", rows[0].Label);
        Assert.AreEqual("Alt+A", rows[0].Hotkey);
    }

    [TestMethod]
    public void TeamCommandsKeepTheGermanSelectionOrderAndNeverRequireEnter()
    {
        var labels = TeamCommands.All.Select(command => command.KeyLabel).ToArray();

        CollectionAssert.AreEqual(new[] { "Q", "W", "E", "R", "T", "Z", "U", "I", "O", "P", "Ü", "A", "S" }, labels);
        Assert.AreEqual("/comment NICK:GRUND", TeamCommands.All[9].Text);
    }

    private sealed class RecordingKeyState(params int[] pressed) : IKeyState
    {
        public bool IsDown(int virtualKey) => pressed.Contains(virtualKey);
    }
}
