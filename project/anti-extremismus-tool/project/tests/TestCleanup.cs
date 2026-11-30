using System;
using System.IO;

namespace Aet.Testing;

internal static class TestPaths
{
    // build/anti-extremismus-tool/ im Repository-Stamm, von der Testausgabe aus aufwärts gefunden
    // (Directory.Build.props leitet bin/ dorthin); nie das Aufrufverzeichnis.
    public static string BuildRoot { get; } = Resolve();

    private static string Resolve()
    {
        for (DirectoryInfo? current = new(AppContext.BaseDirectory); current is not null; current = current.Parent)
            if (string.Equals(current.Name, "anti-extremismus-tool", StringComparison.OrdinalIgnoreCase)
                && string.Equals(current.Parent?.Name, "build", StringComparison.OrdinalIgnoreCase))
                return current.FullName;
        throw new DirectoryNotFoundException("Die Testausgabe liegt nicht unter build/anti-extremismus-tool/ im Repository-Stamm; project/Directory.Build.props des Bereichs wird benötigt.");
    }
}

internal static class TestCleanup
{
    public static void Recycle(string directory, string allowedRoot)
    {
        var root=Path.GetFullPath(allowedRoot).TrimEnd(Path.DirectorySeparatorChar);
        var path=Path.GetFullPath(directory);
        if(!path.StartsWith(root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
            throw new IOException("Testpfad liegt außerhalb des vorgesehenen Bereichs.");
        if(!Directory.Exists(path))return;
        for(var current=path;current is not null && current.Length>=root.Length;current=Path.GetDirectoryName(current))
            if((File.GetAttributes(current)&FileAttributes.ReparsePoint)!=0)throw new IOException("Verknüpfter Testpfad.");
        if(Environment.GetEnvironmentVariable("GITHUB_ACTIONS")=="true" && Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT")=="github-hosted")
            Directory.Delete(path,true);
        else if(OperatingSystem.IsWindows())
            Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(path,
                Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs,
                Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
        else throw new IOException("Für lokale Testdateien wird der Windows-Papierkorb benötigt.");
    }
}
