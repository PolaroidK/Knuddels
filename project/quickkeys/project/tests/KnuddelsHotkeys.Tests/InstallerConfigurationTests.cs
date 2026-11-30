using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class InstallerConfigurationTests
{
    [TestMethod]
    public void InstallerCreatesPerUserStartMenuEntryAndUninstallRegistration()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var installer = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "installer", "KnuddelsHotkeys.iss"));

        StringAssert.Contains(installer, "Name: \"{userprograms}\\{#AppName}\"");
        StringAssert.Contains(installer, "CreateUninstallRegKey=yes");
        StringAssert.Contains(installer, "Uninstallable=yes");
        StringAssert.Contains(installer, "SetupIconFile=..\\src\\knuddels_hotkeys\\assets\\app-quickkeys-wpf.ico");
        StringAssert.Contains(installer, "IconFilename: \"{app}\\app-quickkeys-wpf.ico\"");
    }

    [TestMethod]
    public void InstallerIconContainsClassicWindowsIconFrames()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var icon = File.ReadAllBytes(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "assets", "app-quickkeys-wpf.ico"));

        Assert.IsTrue(icon.Length > 6);
        var frameCount = BitConverter.ToUInt16(icon, 4);
        Assert.AreEqual((ushort)9, frameCount);

        for (var index = 0; index < frameCount; index++)
        {
            var entryOffset = 6 + (16 * index);
            var imageOffset = BitConverter.ToInt32(icon, entryOffset + 12);
            Assert.IsTrue(imageOffset >= 0 && imageOffset + 4 <= icon.Length);
            CollectionAssert.AreEqual(new byte[] { 40, 0, 0, 0 },
                icon[imageOffset..(imageOffset + 4)]);
        }
    }
}
