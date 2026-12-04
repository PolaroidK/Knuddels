using System.IO;

/// <summary>
/// Einstieg für die Dialogvorschau (docs/VORSCHAU.md): --capture-ui-previews &lt;Ordner&gt; durchläuft die Oberflächenprüfung
/// und legt dabei die Aufnahmen ab. Die Tests selbst laufen über dotnet test und nutzen diesen Einstieg nicht.
/// </summary>
internal static class Program
{
    private static int Main(string[] args)
    {
        if (args is not ["--capture-ui-previews", var previewDirectory])
        {
            Console.Error.WriteLine("Aufruf: --capture-ui-previews <Ordner>. Die Tests laufen über dotnet test.");
            return 2;
        }
        UiContractTests.Run(Path.GetFullPath(previewDirectory));
        return 0;
    }
}
