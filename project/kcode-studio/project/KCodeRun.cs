using System.Windows.Documents;

namespace KCodeStudio;

// WPF kann benachbarte Standard-Runs bei Textänderungen zusammenführen und
// ignoriert dabei Tag. Dieser Run bleibt bearbeitbar und behält seine KCode-Metadaten.
public sealed class KCodeRun : Run
{
    public KCodeRun() { }

    public KCodeRun(string text) : base(text) { }
}

// Diese Grenze hält nachfolgende Eingaben außerhalb des Roh-KCodes.
[TextElementEditingBehavior(IsMergeable = false)]
public sealed class RawKCodeSpan : Span
{
    public RawKCodeSpan() { }

    internal RawKCodeSpan(Run run, TextPointer? insertionPosition = null) : base(run, insertionPosition) { }
}
