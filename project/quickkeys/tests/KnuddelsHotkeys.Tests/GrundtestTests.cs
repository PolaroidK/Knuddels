using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

/// <summary>
/// Stufe 2: Die Standardbelegung übersteht Speichern und Neustart, und ein QuickKey schreibt danach seinen Text
/// vollständig in das Ziel. Eingabe, Zwischenablage, Modifierfreigabe und Wartezeiten sind ersetzt.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundtestTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), "KnuddelsHotkeys.Tests", "grundtest-" + Guid.NewGuid().ToString("N"));

    [Fact]
    public void SavedQuickkeySurvivesRestartAndSendsItsText()
    {
        var store = new ConfigurationStore(_directory);
        var configuration = store.Load();
        var changed = configuration.Snippets[0] with { Text = "Grüße 😀", SendEnter = true };
        store.Save(configuration with { Snippets = [changed, .. configuration.Snippets.Skip(1)] });

        var snippet = new ConfigurationStore(_directory).Load().Snippets[0];
        Assert.Equal(changed, snippet);

        var input = new RecordingInput();
        var sender = new TextSender(input, new NoModifiers(), new NoClipboard(), new NoWait());
        var result = sender.Send(snippet.Text, snippet.SendEnter, SendMethod.Type, new SendSettings(AppendSpace: false), () => true);

        Assert.True(result.Sent);
        Assert.Equal("Grüße 😀", input.TypedText);
        Assert.Contains(input.Strokes, stroke => stroke.Value == 0x0D);
    }

    public void Dispose()
    {
        if (Directory.Exists(_directory)) Directory.Delete(_directory, recursive: true);
    }

    private sealed class RecordingInput : IInputSink
    {
        public List<InputStroke> Strokes { get; } = [];

        public string TypedText => new(Strokes.Where(stroke => stroke.Kind == InputStrokeKind.UnicodeDown)
            .Select(stroke => (char)stroke.Value).ToArray());

        public void Send(IReadOnlyList<InputStroke> strokes) => Strokes.AddRange(strokes);
    }

    private sealed class NoModifiers : IModifierReleaser
    {
        public void ReleaseHeldModifiers() { }
    }

    private sealed class NoClipboard : IClipboardService
    {
        public bool TryRead(out string text) { text = string.Empty; return false; }

        public bool TryWrite(string text) => false;
    }

    private sealed class NoWait : IWaiter
    {
        public void Wait(TimeSpan duration) { }
    }
}
