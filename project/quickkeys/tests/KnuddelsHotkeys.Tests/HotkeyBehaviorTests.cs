using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;
using KnuddelsHotkeys.Services;
using System.Runtime.InteropServices;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.QuickKeys)]
public sealed class HotkeyBehaviorTests
{
    [Fact]
    public void NumericAltHotkeyGetsNumpadAlias()
    {
        var snippet = new Snippet("Hinweis", HotkeyNotation.Alt, '3', "Text", false, SendMethod.Type);

        var registrations = HotkeyRegistrations.Expand([snippet]);

        Assert.Equal(2, registrations.Count);
        Assert.Equal(0x63u, registrations[1].VirtualKey);
    }

    [Fact]
    public void FixedQuickkeysKeepAllNumericAndNumpadRegistrationsWithoutAltB()
    {
        var snippets = DefaultSnippets.Create();
        var registrations = HotkeyRegistrations.Expand(snippets);

        Assert.Equal(12, snippets.Count);
        Assert.DoesNotContain(snippets, snippet => snippet.VirtualKey == 'B');
        Assert.Equal(22, registrations.Count);
        Assert.Equal(Enumerable.Range(0, 10).Select(value => (uint)('0' + value)).ToArray(), snippets.Take(10).Select(snippet => snippet.VirtualKey).ToArray());
    }

    [Fact]
    public void NonNumericOrNonAltHotkeyGetsNoNumpadAlias()
    {
        var letter = new Snippet("A", HotkeyNotation.Alt, 'A', "Text", false, SendMethod.Type);
        var controlDigit = new Snippet("1", HotkeyNotation.Control, '1', "Text", false, SendMethod.Type);

        Assert.Single(HotkeyRegistrations.Expand([letter]));
        Assert.Single(HotkeyRegistrations.Expand([controlDigit]));
    }

    [Fact]
    public void WindowGuard_AcceptsKnuddelsChannelTitleOnlyWithKnuddelsRuntime()
    {
        var knuddels = new TargetWindow((nint)1, "Channel: Hall of Games, Nick: Chip und Chap",
            @"C:\Users\alexk\Knuddels-Stapp\CommonFiles\Java\bin\javaw.exe", 10,
            System.Drawing.Rectangle.Empty);
        var unrelated = knuddels with { ProcessPath = @"C:\Program Files\Java\bin\javaw.exe" };

        Assert.True(WindowGuard.IsAllowed(knuddels, enabled: true));
        Assert.False(WindowGuard.IsAllowed(unrelated, enabled: true));
    }

    [Fact]
    public void WindowGuard_AcceptsBothJavaLaunchersInKnuddelsInstallations()
    {
        var java = new TargetWindow((nint)1, "Channel: Hall of Games, Nick: Chip und Chap",
            @"C:\Program Files\Knuddels\runtime\bin\java.exe", 10,
            System.Drawing.Rectangle.Empty);
        var unrelatedJava = java with
        {
            ProcessPath = @"C:\Program Files\Java\bin\java.exe",
        };

        Assert.True(WindowGuard.IsAllowed(java, enabled: true));
        Assert.False(WindowGuard.IsAllowed(unrelatedJava, enabled: true));
    }

    [Fact]
    public void OverlayAcceptsEveryExternalActiveWindow()
    {
        var activeProgram = new TargetWindow((nint)5, "Editor", @"C:\Tools\Editor.exe", 42,
            System.Drawing.Rectangle.Empty);

        Assert.True(OverlayController.IsEligibleTarget(activeProgram, ownProcessId: 1));
        Assert.False(OverlayController.IsEligibleTarget(activeProgram with { Handle = nint.Zero }, ownProcessId: 1));
        Assert.False(OverlayController.IsEligibleTarget(activeProgram with { ProcessId = 1 }, ownProcessId: 1));
    }

    [Fact]
    public void RepeatGuardSkipsOnlyImmediateRepeatOfSameSnippet()
    {
        var now = 1000L;
        var guard = new RepeatGuard(() => now);
        var first = new Snippet("A", HotkeyNotation.Alt, 'A', "A", false, SendMethod.Type);
        var second = first with { Label = "B", VirtualKey = 'B' };

        Assert.False(guard.ShouldSkip(first, 500));
        now += 100;
        Assert.True(guard.ShouldSkip(first, 500));
        Assert.False(guard.ShouldSkip(second, 500));
    }

    [Fact]
    public void RepeatGuardCanBeDisabled()
    {
        var guard = new RepeatGuard(() => 1);
        var snippet = new Snippet("A", HotkeyNotation.Alt, 'A', "A", false, SendMethod.Type);

        Assert.False(guard.ShouldSkip(snippet, 0));
        Assert.False(guard.ShouldSkip(snippet, 0));
    }

    [Fact]
    public void OverlayAppearsOnlyAfterConfiguredHoldDurationAndResetsWhenDenied()
    {
        var trigger = new OverlayHoldTrigger();

        Assert.False(trigger.Update(100, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.False(trigger.Update(349, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.True(trigger.Update(350, modifierHeld: true, allowed: true, delayMilliseconds: 250));
        Assert.False(trigger.Update(360, modifierHeld: true, allowed: false, delayMilliseconds: 250));
        Assert.False(trigger.Update(400, modifierHeld: true, allowed: true, delayMilliseconds: 250));
    }

    [Fact]
    public void OverlayDetectsEitherPhysicalAltKey()
    {
        var leftAlt = new RecordingKeyState(0xA4);
        var rightAlt = new RecordingKeyState(0xA5);

        Assert.True(ModifierHoldState.IsHeld(HotkeyNotation.Alt, leftAlt));
        Assert.True(ModifierHoldState.IsHeld(HotkeyNotation.Alt, rightAlt));
    }

    [Fact]
    public void OverlayRowsAreShortNamedAndLimited()
    {
        var snippets = Enumerable.Range(0, OverlayRows.MaximumRows + 1)
            .Select(index => new Snippet(index == 0 ? " " : $"Eintrag {index}",
                HotkeyNotation.Alt, (uint)('A' + index), "Text", false, SendMethod.Type));

        var rows = OverlayRows.Create(snippets);

        Assert.Equal(OverlayRows.MaximumRows, rows.Count);
        Assert.Equal("(ohne Namen)", rows[0].Label);
        Assert.Equal("Alt+A", rows[0].Hotkey);
    }

    [Fact]
    public void TeamCommandsKeepTheGermanSelectionOrderAndNeverRequireEnter()
    {
        var labels = TeamCommands.All.Select(command => command.KeyLabel).ToArray();

        Assert.Equal(new[] { "Q", "W", "E", "R", "T", "Z", "U", "I", "O", "P", "Ü", "A", "S" }, labels);
        Assert.Equal("/comment NICK:GRUND", TeamCommands.All[9].Text);
    }

    private sealed class RecordingKeyState(params int[] pressed) : IKeyState
    {
        public bool IsDown(int virtualKey) => pressed.Contains(virtualKey);
    }
}

/// <summary>Plattformvertrag der Windows-Eingabe, Grundlage aller Sendewege.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class NativeInputTests
{
    [Fact]
    public void NativeInputStructHasTheWindowsRequiredSize()
    {
        var expectedSize = IntPtr.Size == 8 ? 40 : 28;

        Assert.Equal(expectedSize, Marshal.SizeOf<NativeMethods.Input>());
        Assert.Equal(IntPtr.Size == 8 ? 72 : 48, Marshal.SizeOf<NativeMethods.GuiThreadInfo>());
    }
}
