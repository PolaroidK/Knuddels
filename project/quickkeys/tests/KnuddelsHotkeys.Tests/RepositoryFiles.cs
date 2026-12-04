namespace KnuddelsHotkeys.Tests;

internal static class RepositoryFiles
{
    /// <summary>
    /// Bereichswurzel project/quickkeys. Die Testausgabe liegt im Repository-Stamm unter
    /// build/quickkeys/; die Suche läuft deshalb aufwärts und erkennt sowohl die Bereichswurzel
    /// selbst als auch den Repository-Stamm, der sie unter project/quickkeys enthält.
    /// </summary>
    public static string Root
    {
        get
        {
            for (var directory = new DirectoryInfo(AppContext.BaseDirectory);
                 directory is not null; directory = directory.Parent)
            {
                foreach (var candidate in new[]
                         {
                             directory.FullName,
                             Path.Combine(directory.FullName, "project", "quickkeys"),
                         })
                {
                    if (File.Exists(Path.Combine(candidate,
                            "installer", "KnuddelsQuickKeys.Installer.wixproj")))
                    {
                        return candidate;
                    }
                }
            }
            throw new DirectoryNotFoundException("QuickKeys-Bereichswurzel nicht gefunden.");
        }
    }
}
