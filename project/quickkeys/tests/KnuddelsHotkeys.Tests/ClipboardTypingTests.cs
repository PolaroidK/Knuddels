using System.Drawing;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.Tastaturhelfer)]
public sealed class ClipboardTypingTests
{
    private static Task NoDelay(TimeSpan _, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task MacroKeyAcceptsMacroCommandsAndRejectsOtherClipboardContentBeforeTyping()
    {
        foreach (var text in new[] { "/macro bot:Prüfnick", "/macro warn:Prüfnick|Gültiger Kommentar|Hallo!", "/macro verifylock:Prüfnick|Prüfung|123", "/MACRO bot:Prüfnick" })
        {
            var input = new RecordingInput();
            var result = await new ClipboardTypingService(input, new Modifiers(), new Clipboard(text), NoDelay)
                .TypeAsync(new(), () => true);
            Assert.True(result.Sent, result.Error);
            Assert.Equal(text, input.Text);
        }
        foreach (var text in new[] { "Hallo", "Prüfnick", "/m Prüfnick:Text", "/comment Prüfnick:Text", "/go Channel", "/macro", "/macro ", " /macro bot:Prüfnick", "/macro :Prüfnick", "/macro bot extra:Prüfnick", "/macrobot:Prüfnick" })
        {
            var input = new RecordingInput();
            var modifiers = new Modifiers();
            var result = await new ClipboardTypingService(input, modifiers, new Clipboard(text), NoDelay)
                .TypeAsync(new(), () => true);
            Assert.False(result.Sent, text);
            Assert.Empty(input.Strokes);
            Assert.Equal(0, modifiers.Calls);
        }
    }

    [Fact]
    public async Task TypesExactClipboardSnapshotWithoutPasteEnterOrClipboardWrites()
    {
        const string text = "/macro warn:Prüfnick|Hinweis ÄÖÜß - MS: *1.234.567.890|Hallo 😀 ## °>/info<° \\_";
        var input = new RecordingInput();
        var clipboard = new Clipboard(text);
        var sender = new ClipboardTypingService(input, new Modifiers(), clipboard, (_, _) =>
        {
            clipboard.Text = "Geändert während der Ausgabe";
            return Task.CompletedTask;
        });

        var result = await sender.TypeAsync(new(), () => true);

        Assert.True(result.Sent, result.Error);
        Assert.Equal(text, input.Text);
        Assert.True(input.Strokes.All(item => item.Kind is InputStrokeKind.UnicodeDown or InputStrokeKind.UnicodeUp));
        Assert.Equal(text.Length * 2, input.Strokes.Count);
        Assert.Equal(1, clipboard.Reads);
        Assert.Equal(0, clipboard.Writes);
    }

    [Fact]
    public async Task RejectsEveryLineBreakAndControlCharacterBeforeAnyInput()
    {
        foreach (var invalid in new[] { "", " ", "A\r\nB", "A\nB", "A\rB", "A\tB", "A\0B", "A\u001bB", "A\u2028B", "A\u2029B", new string('A', 4097) })
        {
            var input = new RecordingInput();
            var modifiers = new Modifiers();
            var sender = new ClipboardTypingService(input, modifiers, new Clipboard(invalid), NoDelay);
            Assert.False((await sender.TypeAsync(new(), () => true)).Sent);
            Assert.Empty(input.Strokes);
            Assert.Equal(0, modifiers.Calls);
        }
    }

    [Fact]
    public async Task DeniedTargetAndDisabledHelperNeverReadClipboard()
    {
        var clipboard = new Clipboard("Text");
        var sender = new ClipboardTypingService(new RecordingInput(), new Modifiers(), clipboard, NoDelay);
        Assert.False((await sender.TypeAsync(new(), () => false)).Sent);
        Assert.False((await sender.TypeAsync(new(Enabled: false), () => true)).Sent);
        Assert.Equal(0, clipboard.Reads);
    }

    [Fact]
    public async Task FocusChangeStopsRemainingTextWithoutSubmitting()
    {
        var input = new RecordingInput();
        var sender = new ClipboardTypingService(input, new Modifiers(), new Clipboard("/macro bot:Prüfnick"), NoDelay);
        var result = await sender.TypeAsync(new(), () => input.Text.Length < 2);
        Assert.False(result.Sent);
        Assert.Equal("/m", input.Text);
        Assert.False(sender.IsBusy);
    }

    [Fact]
    public async Task CancellationStopsPendingTypingAndParallelInvocationDoesNotReadAgain()
    {
        var input = new RecordingInput();
        var clipboard = new Clipboard("/macro bot:Prüfnick");
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var cancellation = new CancellationTokenSource();
        var sender = new ClipboardTypingService(input, new Modifiers(), clipboard, async (_, token) =>
        {
            entered.TrySetResult();
            await Task.Delay(Timeout.InfiniteTimeSpan, token);
        });
        var pending = sender.TypeAsync(new(), () => true, cancellation.Token);
        await entered.Task;
        Assert.True(sender.IsBusy);
        Assert.False((await sender.TypeAsync(new(), () => true)).Sent);
        Assert.Equal(1, clipboard.Reads);
        cancellation.Cancel();
        Assert.False((await pending).Sent);
        Assert.Empty(input.Strokes);
        Assert.False(sender.IsBusy);
    }

    [Fact]
    public async Task ClipboardAndNativeInputFailuresAreReportedWithoutRetryingText()
    {
        var unreadable = new Clipboard("Text") { Readable = false };
        var sink = new RecordingInput();
        Assert.False((await new ClipboardTypingService(sink, new Modifiers(), unreadable, NoDelay)
            .TypeAsync(new(), () => true)).Sent);
        Assert.Empty(sink.Strokes);
        var calls = 0;
        sink.BeforeSend = () => { calls++; throw new InputSendException("Windows verweigert die Eingabe."); };
        var result = await new ClipboardTypingService(sink, new Modifiers(), new Clipboard("/macro bot:Prüfnick"), NoDelay)
            .TypeAsync(new(), () => true);
        Assert.False(result.Sent);
        Assert.Equal(1, calls);
    }

    [Fact]
    public void TargetRequiresSameExternalWindowProcessAndFocusedControl()
    {
        var initial = new TargetWindow((nint)1, "Prüffenster", "fixture.exe", 42, Rectangle.Empty, (nint)2);
        Assert.True(ClipboardTypingTarget.IsUnchanged(initial, initial, 99));
        Assert.False(ClipboardTypingTarget.IsUnchanged(initial, initial, 42));
        Assert.False(ClipboardTypingTarget.IsUnchanged(initial, initial with { Handle = (nint)3 }, 99));
        Assert.False(ClipboardTypingTarget.IsUnchanged(initial, initial with { FocusHandle = (nint)4 }, 99));
        Assert.False(ClipboardTypingTarget.IsUnchanged(initial, initial with { ProcessId = 43 }, 99));
        Assert.False(ClipboardTypingTarget.IsUnchanged(initial with { FocusHandle = nint.Zero }, initial, 99));
    }

    [Fact]
    public void OwnHotkeyDefaultsToAltInsertAndDetectsNumpadCollisions()
    {
        Assert.Equal("Alt+Einfg", new ClipboardTypingSettings().Hotkey);
        Assert.True(new ClipboardTypingSettings().TryValidate(DefaultSnippets.Create(), out _));
        Assert.False(new ClipboardTypingSettings(VirtualKey: 0x63).TryValidate(DefaultSnippets.Create(), out _));
        Assert.False(new ClipboardTypingSettings(Modifiers: 0).TryValidate([], out _));
        Assert.False(new ClipboardTypingSettings(VirtualKey: 0x0D).TryValidate([], out _));
        Assert.False(new ClipboardTypingSettings(TypeDelayMilliseconds: 0).TryValidate([], out _));
    }

    private sealed class Clipboard(string text) : IClipboardService
    {
        public string Text { get; set; } = text;
        public bool Readable { get; init; } = true;
        public int Reads { get; private set; }
        public int Writes { get; private set; }
        public bool TryRead(out string value) { Reads++; value = Text; return Readable; }
        public bool TryWrite(string value) { Writes++; Text = value; return true; }
    }

    private sealed class Modifiers : IModifierReleaser
    {
        public int Calls { get; private set; }
        public void ReleaseHeldModifiers() => Calls++;
    }

    private sealed class RecordingInput : IInputSink
    {
        public Action? BeforeSend { get; set; }
        public List<InputStroke> Strokes { get; } = [];
        public string Text => new(Strokes.Where(item => item.Kind == InputStrokeKind.UnicodeDown).Select(item => (char)item.Value).ToArray());
        public void Send(IReadOnlyList<InputStroke> strokes) { BeforeSend?.Invoke(); Strokes.AddRange(strokes); }
    }
}
