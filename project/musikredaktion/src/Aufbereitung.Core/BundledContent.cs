using System.Reflection;

namespace Aufbereitung;

internal static class BundledContent
{
    static readonly Assembly App = typeof(BundledContent).Assembly;

    public static Stream Open(string name) => App.GetManifestResourceStream("Aufbereitung." + name.Replace('\\', '.'))
        ?? throw new FileNotFoundException("Gebündelte Anwendungsdatei fehlt.", name);

    public static string MaterializeDocument(string name)
    {
        string fileName = Path.GetFileName(name);
        string folder = Path.Combine(AppPaths.DataRoot, "Dokumente");
        Directory.CreateDirectory(folder);
        string path = Path.Combine(folder, fileName);
        using var source = Open(name);
        using var destination = File.Create(path);
        source.CopyTo(destination);
        return path;
    }
}
