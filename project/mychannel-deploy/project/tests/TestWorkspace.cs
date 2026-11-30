using System.IO;

internal static class TestWorkspace
{
    internal static void Recycle(string path)
    {
        var absolute = Path.GetFullPath(path);
        var temporary = Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!absolute.StartsWith(temporary, StringComparison.OrdinalIgnoreCase) || !Path.GetFileName(absolute).StartsWith("mychannel-", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Kein eigener isolierter Testordner.");
        MyChannelDeploy.Core.ReadyRelease.RejectLinks(absolute);
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true" && Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT") == "github-hosted")
            Directory.Delete(absolute, recursive: true);
        else Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(absolute, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
    }
}
