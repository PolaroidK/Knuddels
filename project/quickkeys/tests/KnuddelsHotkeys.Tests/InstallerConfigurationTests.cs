using System.Xml.Linq;
using KnuddelsHotkeys.Core;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

/// <summary>
/// WiX-Vertrag des Installers (Baustein windows-release): Versionsstelle und Produktdaten aus Directory.Build.props,
/// genau ein WiX-Projekt, MSI pro Maschine unter Programme\Solvex, Übergang vom früheren Inno-Setup und Autostart.
/// </summary>
[TestClass]
public sealed class InstallerConfigurationTests
{
    private static readonly XNamespace Wix = "http://wixtoolset.org/schemas/v4/wxs";

    [TestMethod]
    public void ReleasePropertiesAreDefinedExactlyOnceInDirectoryBuildProps()
    {
        var properties = XDocument.Load(Path.Combine(RepositoryFiles.Root, "Directory.Build.props"));

        foreach (var name in new[] { "Version", "Company", "Product", "ReleaseAsset" })
        {
            Assert.AreEqual(1, properties.Descendants(name).Count(), name);
        }
        Assert.AreEqual("Solvex", properties.Descendants("Company").Single().Value);
        Assert.AreEqual("Knuddels QuickKeys", properties.Descendants("Product").Single().Value);
        Assert.AreEqual("KnuddelsQuickKeys-$(Version).msi", properties.Descendants("ReleaseAsset").Single().Value);
        var project = XDocument.Load(Path.Combine(RepositoryFiles.Root, "KnuddelsHotkeys.csproj"));
        Assert.IsFalse(project.Descendants().Any(element => element.Name.LocalName.EndsWith("Version", StringComparison.Ordinal)),
            "Die Anwendung übernimmt ihre Version aus Directory.Build.props.");
    }

    [TestMethod]
    public void InstallerIsSingleWixProjectBuildingPerMachineMsi()
    {
        var installerDirectory = Path.Combine(RepositoryFiles.Root, "installer");
        var projects = Directory.GetFiles(installerDirectory, "*.wixproj");
        Assert.AreEqual(1, projects.Length);
        Assert.AreEqual("KnuddelsQuickKeys.Installer.wixproj", Path.GetFileName(projects[0]));
        Assert.AreEqual(0, Directory.GetFiles(installerDirectory, "*.iss").Length);

        var project = XDocument.Load(projects[0]);
        Assert.AreEqual("WixToolset.Sdk/6.0.2", project.Root!.Attribute("Sdk")!.Value);
        StringAssert.Contains(project.Descendants("OutputName").Single().Value, "$(ReleaseAsset)");

        var package = LoadPackage();
        Assert.AreEqual("Solvex", package.Attribute("Manufacturer")!.Value);
        Assert.AreEqual("perMachine", package.Attribute("Scope")!.Value);
        Assert.AreEqual("$(var.ProductName)", package.Attribute("Name")!.Value);
        Assert.AreEqual("$(var.ProductVersion)", package.Attribute("Version")!.Value);
        Assert.AreEqual("867EA90E-30C1-437F-B220-6E05752DAF5A", package.Attribute("UpgradeCode")!.Value);
        Assert.AreEqual(1, package.Elements(Wix + "MajorUpgrade").Count());

        var installFolder = package.Descendants(Wix + "Directory").Single(directory => (string?)directory.Attribute("Id") == "INSTALLFOLDER");
        Assert.AreEqual("QuickKeys", installFolder.Attribute("Name")!.Value);
        Assert.AreEqual("Solvex", installFolder.Parent!.Attribute("Name")!.Value);
        Assert.AreEqual("ProgramFiles64Folder", installFolder.Parent!.Parent!.Attribute("Id")!.Value);
    }

    [TestMethod]
    public void InstallerRemovesPreviousInnoSetupFromMachineRegistry()
    {
        var package = LoadPackage();
        var search = package.Descendants(Wix + "RegistrySearch").Single();
        Assert.AreEqual("HKLM", search.Attribute("Root")!.Value);
        Assert.AreEqual(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}_is1",
            search.Attribute("Key")!.Value);

        var removeOldSetup = CustomAction(package, "RemoveOldSetup");
        Assert.AreEqual("no", removeOldSetup.Attribute("Impersonate")!.Value);
        StringAssert.Contains(removeOldSetup.Attribute("ExeCommand")!.Value, "[OLDSETUPUNINSTALL] /VERYSILENT");
        Assert.AreEqual("OLDSETUPUNINSTALL AND NOT REMOVE", Sequenced(package, "RemoveOldSetup").Attribute("Condition")!.Value);
    }

    [TestMethod]
    public void InstallerKeepsAutostartTaskAndRemovesItOnFinalUninstall()
    {
        var package = LoadPackage();
        var configure = CustomAction(package, "ConfigureAutostart").Attribute("ExeCommand")!.Value;
        StringAssert.Contains(configure, "[#AutostartScript]");
        StringAssert.Contains(configure, "-UserSid [UserSID] [AUTOSTARTSWITCH]");
        Assert.AreEqual("NOT REMOVE", Sequenced(package, "ConfigureAutostart").Attribute("Condition")!.Value);

        var taskNames = $"({AppIdentity.Id} {string.Join(' ', AppIdentity.LegacyAutostartNames)})";
        foreach (var action in new[] { "RemoveAutostart", "RemoveAutostartValue" })
        {
            StringAssert.Contains(CustomAction(package, action).Attribute("ExeCommand")!.Value, taskNames);
            Assert.AreEqual("REMOVE ~= \"ALL\" AND NOT UPGRADINGPRODUCTCODE", Sequenced(package, action).Attribute("Condition")!.Value);
        }

        var script = File.ReadAllText(Path.Combine(RepositoryFiles.Root, "installer", "Set-AutostartTask.ps1"));
        StringAssert.Contains(script, $"$taskName = '{AppIdentity.Id}'");
        StringAssert.Contains(script, $"$legacyTaskNames = @({string.Join(", ", AppIdentity.LegacyAutostartNames.Select(name => $"'{name}'"))})");
        StringAssert.Contains(script, "-RunLevel Highest");
        StringAssert.Contains(script, "-Argument '--tray'");
    }

    [TestMethod]
    public void InstallerIconContainsClassicWindowsIconFrames()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var icon = File.ReadAllBytes(Path.Combine(repositoryRoot,
            "src", "knuddels_hotkeys", "assets", "app-quickkeys-wpf.ico"));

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

    private static XElement LoadPackage() =>
        XDocument.Load(Path.Combine(RepositoryFiles.Root, "installer", "Package.wxs")).Root!.Element(Wix + "Package")!;

    private static XElement CustomAction(XElement package, string id) =>
        package.Elements(Wix + "CustomAction").Single(action => (string?)action.Attribute("Id") == id);

    private static XElement Sequenced(XElement package, string id) =>
        package.Element(Wix + "InstallExecuteSequence")!.Elements(Wix + "Custom").Single(custom => (string?)custom.Attribute("Action") == id);
}
