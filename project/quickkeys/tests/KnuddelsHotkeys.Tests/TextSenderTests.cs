using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.QuickKeys)]
public sealed class TextSenderTests
{
    [Fact]
    public void Type_WritesExactUtf16TextIncludingEmoji()
    {
        var input = new RecordingInput();
        var sender = Sender(input);

        var result = sender.Send("Für 😀", false, SendMethod.Type,
            new SendSettings(AppendSpace: false), () => true);

        Assert.True(result.Sent);
        Assert.Equal("Für 😀", input.TypedText);
    }

    [Fact]
    public void Type_PreservesExistingTextBySendingControlEndFirst()
    {
        var input = new RecordingInput();
        var sender = Sender(input);

        sender.Send("Hallo", false, SendMethod.Type, new SendSettings(AppendSpace: false), () => true);

        var firstUnicode = input.Strokes.FindIndex(stroke => stroke.Kind == InputStrokeKind.UnicodeDown);
        var end = input.Strokes.FindIndex(stroke => stroke.Value == 0x23);
        Assert.True(end >= 0 && end < firstUnicode);
    }

    [Fact]
    public void Type_AbortsAfterWindowSwitchWithoutTextOrEnter()
    {
        var input = new RecordingInput();
        var allowed = true;
        var sender = Sender(input, new CallbackWaiter(_ => allowed = false));

        var result = sender.Send("AB", true, SendMethod.Type,
            new SendSettings(AppendSpace: false, PreTypeDelayMilliseconds: 1), () => allowed);

        Assert.False(result.Sent);
        Assert.Equal(string.Empty, input.TypedText);
        Assert.DoesNotContain(input.Strokes, stroke => stroke.Value == 0x0D);
    }

    [Fact]
    public void Paste_RestoresClipboardOnlyAfterPasteWait()
    {
        var input = new RecordingInput();
        var clipboard = new RecordingClipboard("Vorher");
        var waits = new List<TimeSpan>();
        var sender = Sender(input, new CallbackWaiter(waits.Add), clipboard);

        var result = sender.Send("Text", false, SendMethod.Paste,
            new SendSettings(AppendSpace: false), () => true);

        Assert.True(result.Sent);
        Assert.Equal(new[] { "Text", "Vorher" }, clipboard.Writes);
        Assert.Contains(waits, wait => wait >= TimeSpan.FromMilliseconds(450));
        Assert.Contains(input.Strokes, stroke => stroke.Value == 0x56);
    }

    [Fact]
    public void Separate_DoesNotBreakChatCommands()
    {
        Assert.Equal("/admin ?time", TextSender.Separate("/admin ?time", appendSpace: true));
        Assert.Equal(" Hinweis", TextSender.Separate("Hinweis", appendSpace: true));
    }

    private static TextSender Sender(
        RecordingInput input,
        IWaiter? waiter = null,
        IClipboardService? clipboard = null) =>
        new(input, new NoopModifierReleaser(), clipboard ?? new RecordingClipboard(string.Empty), waiter ?? new CallbackWaiter(_ => { }));

    private sealed class RecordingInput : IInputSink
    {
        public List<InputStroke> Strokes { get; } = [];

        public string TypedText => new(Strokes.Where(stroke => stroke.Kind == InputStrokeKind.UnicodeDown)
            .Select(stroke => (char)stroke.Value).ToArray());

        public void Send(IReadOnlyList<InputStroke> strokes) => Strokes.AddRange(strokes);
    }

    private sealed class NoopModifierReleaser : IModifierReleaser
    {
        public void ReleaseHeldModifiers() { }
    }

    private sealed class CallbackWaiter(Action<TimeSpan> callback) : IWaiter
    {
        public void Wait(TimeSpan duration) => callback(duration);
    }

    private sealed class RecordingClipboard(string content) : IClipboardService
    {
        public List<string> Writes { get; } = [];

        public bool TryRead(out string text)
        {
            text = content;
            return true;
        }

        public bool TryWrite(string text)
        {
            content = text;
            Writes.Add(text);
            return true;
        }
    }
}
