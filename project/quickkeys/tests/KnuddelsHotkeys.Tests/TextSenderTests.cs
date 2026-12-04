using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class TextSenderTests
{
    [TestMethod]
    public void Type_WritesExactUtf16TextIncludingEmoji()
    {
        var input = new RecordingInput();
        var sender = Sender(input);

        var result = sender.Send("Für 😀", false, SendMethod.Type,
            new SendSettings(AppendSpace: false), () => true);

        Assert.IsTrue(result.Sent);
        Assert.AreEqual("Für 😀", input.TypedText);
    }

    [TestMethod]
    public void Type_PreservesExistingTextBySendingControlEndFirst()
    {
        var input = new RecordingInput();
        var sender = Sender(input);

        sender.Send("Hallo", false, SendMethod.Type, new SendSettings(AppendSpace: false), () => true);

        var firstUnicode = input.Strokes.FindIndex(stroke => stroke.Kind == InputStrokeKind.UnicodeDown);
        var end = input.Strokes.FindIndex(stroke => stroke.Value == 0x23);
        Assert.IsTrue(end >= 0 && end < firstUnicode);
    }

    [TestMethod]
    public void Type_AbortsAfterWindowSwitchWithoutTextOrEnter()
    {
        var input = new RecordingInput();
        var allowed = true;
        var sender = Sender(input, new CallbackWaiter(_ => allowed = false));

        var result = sender.Send("AB", true, SendMethod.Type,
            new SendSettings(AppendSpace: false, PreTypeDelayMilliseconds: 1), () => allowed);

        Assert.IsFalse(result.Sent);
        Assert.AreEqual(string.Empty, input.TypedText);
        Assert.IsFalse(input.Strokes.Any(stroke => stroke.Value == 0x0D));
    }

    [TestMethod]
    public void Paste_RestoresClipboardOnlyAfterPasteWait()
    {
        var input = new RecordingInput();
        var clipboard = new RecordingClipboard("Vorher");
        var waits = new List<TimeSpan>();
        var sender = Sender(input, new CallbackWaiter(waits.Add), clipboard);

        var result = sender.Send("Text", false, SendMethod.Paste,
            new SendSettings(AppendSpace: false), () => true);

        Assert.IsTrue(result.Sent);
        CollectionAssert.AreEqual(new[] { "Text", "Vorher" }, clipboard.Writes);
        Assert.IsTrue(waits.Any(wait => wait >= TimeSpan.FromMilliseconds(450)));
        Assert.IsTrue(input.Strokes.Any(stroke => stroke.Value == 0x56));
    }

    [TestMethod]
    public void Separate_DoesNotBreakChatCommands()
    {
        Assert.AreEqual("/admin ?time", TextSender.Separate("/admin ?time", appendSpace: true));
        Assert.AreEqual(" Hinweis", TextSender.Separate("Hinweis", appendSpace: true));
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
