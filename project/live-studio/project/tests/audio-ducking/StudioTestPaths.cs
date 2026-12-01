internal static class StudioTestPaths
{
    private static readonly string Workspace = FindWorkspace();
    internal static string SourceDirectory { get; } = Path.Combine(Workspace, "project", "live-studio", "project", "src");
    internal static string BuildDirectory { get; } = Path.Combine(Workspace, "build", "live-studio");

    private static string FindWorkspace()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var source = Path.Combine(directory.FullName, "project", "live-studio", "project", "src", "broadcast.js");
            if (File.Exists(source)) return directory.FullName;
        }
        throw new InvalidOperationException("Der Live-Studio-Projektordner wurde nicht gefunden.");
    }
}
