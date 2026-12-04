using System.IO;

internal static class TestWorkspace
{
    internal static void Delete(string path)
    {
        var absolute = Path.GetFullPath(path);
        var temporary = Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!absolute.StartsWith(temporary, StringComparison.OrdinalIgnoreCase) || !Path.GetFileName(absolute).StartsWith("mychannel-", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Kein eigener isolierter Testordner.");
        MyChannelDeploy.Core.ReadyRelease.RejectLinks(absolute);
        // Eigene isolierte Testordner werden direkt gelöscht; ein Papierkorb ist nicht erforderlich.
        Directory.Delete(absolute, recursive: true);
    }
}
