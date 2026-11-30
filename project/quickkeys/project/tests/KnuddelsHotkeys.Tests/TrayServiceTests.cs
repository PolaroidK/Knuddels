using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class TrayServiceTests
{
    [TestMethod]
    public void BalloonNotificationClickReopensTheMainWindow()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var source = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "Services", "TrayService.cs"));

        StringAssert.Contains(source, "_icon.BalloonTipClicked += (_, _) => showWindow();");
    }
}
