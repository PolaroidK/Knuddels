using System.Xml.Linq;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Tests;

/// <summary>
/// WiX-Vertrag des Installers (Baustein windows-release): Versionsstelle und Produktdaten aus Directory.Build.props,
/// genau ein WiX-Projekt, MSI pro Maschine unter Programme\Solvex, Übergang vom früheren Inno-Setup und Autostart.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Installer)]
public sealed class InstallerConfigurationTests
{
    private static readonly XNamespace Wix = "http://wixtoolset.org/schemas/v4/wxs";

    [Fact]
    public void ReleasePropertiesAreDefinedExactlyOnceInDirectoryBuildProps()
    {
        var properties = XDocument.Load(Path.Combine(RepositoryFiles.Root, "Directory.Build.props"));

        foreach (var name in new[] { "Version", "Company", "Product", "ReleaseAsset" })
        {
            Assert.True(properties.Descendants(name).Count() == 1, name);
        }
        Assert.Equal("Solvex", properties.Descendants("Company").Single().Value);
        Assert.Equal("Knuddels QuickKeys", properties.Descendants("Product").Single().Value);
        Assert.Equal("KnuddelsQuickKeys-$(Version).msi", properties.Descendants("ReleaseAsset").Single().Value);
        var project = XDocument.Load(Path.Combine(RepositoryFiles.Root, "KnuddelsHotkeys.csproj"));
        Assert.False(project.Descendants().Any(element => element.Name.LocalName.EndsWith("Version", StringComparison.Ordinal)),
            "Die Anwendung übernimmt ihre Version aus Directory.Build.props.");
    }

    [Fact]
    public void InstallerIsSingleWixProjectBuildingPerMachineMsi()
    {
        var installerDirectory = Path.Combine(RepositoryFiles.Root, "installer");
        var projects = Directory.GetFiles(installerDirectory, "*.wixproj");
        Assert.Single(projects);
        Assert.Equal("KnuddelsQuickKeys.Installer.wixproj", Path.GetFileName(projects[0]));
        Assert.Empty(Directory.GetFiles(installerDirectory, "*.iss"));

        var project = XDocument.Load(projects[0]);
        Assert.Equal("WixToolset.Sdk/6.0.2", project.Root!.Attribute("Sdk")!.Value);
        Assert.Contains("$(ReleaseAsset)", project.Descendants("OutputName").Single().Value);

        var package = LoadPackage();
        Assert.Equal("Solvex", package.Attribute("Manufacturer")!.Value);
        Assert.Equal("perMachine", package.Attribute("Scope")!.Value);
        Assert.Equal("$(var.ProductName)", package.Attribute("Name")!.Value);
        Assert.Equal("$(var.ProductVersion)", package.Attribute("Version")!.Value);
        Assert.Equal("867EA90E-30C1-437F-B220-6E05752DAF5A", package.Attribute("UpgradeCode")!.Value);
        Assert.Single(package.Elements(Wix + "MajorUpgrade"));

        var installFolder = package.Descendants(Wix + "Directory").Single(directory => (string?)directory.Attribute("Id") == "INSTALLFOLDER");
        Assert.Equal("QuickKeys", installFolder.Attribute("Name")!.Value);
        Assert.Equal("Solvex", installFolder.Parent!.Attribute("Name")!.Value);
        Assert.Equal("ProgramFiles64Folder", installFolder.Parent!.Parent!.Attribute("Id")!.Value);
    }

    [Fact]
    public void InstallerRemovesPreviousInnoSetupFromMachineRegistry()
    {
        var package = LoadPackage();
        var search = package.Descendants(Wix + "RegistrySearch").Single();
        Assert.Equal("HKLM", search.Attribute("Root")!.Value);
        Assert.Equal(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}_is1", search.Attribute("Key")!.Value);

        var removeOldSetup = CustomAction(package, "RemoveOldSetup");
        Assert.Equal("no", removeOldSetup.Attribute("Impersonate")!.Value);
        Assert.Contains("[OLDSETUPUNINSTALL] /VERYSILENT", removeOldSetup.Attribute("ExeCommand")!.Value);
        Assert.Equal("OLDSETUPUNINSTALL AND NOT REMOVE", Sequenced(package, "RemoveOldSetup").Attribute("Condition")!.Value);
    }

    [Fact]
    public void InstallerKeepsAutostartTaskAndRemovesItOnFinalUninstall()
    {
        var package = LoadPackage();
        var configure = CustomAction(package, "ConfigureAutostart").Attribute("ExeCommand")!.Value;
        Assert.Contains("[#AutostartScript]", configure);
        Assert.Contains("-UserSid [UserSID] [AUTOSTARTSWITCH]", configure);
        Assert.Equal("NOT REMOVE", Sequenced(package, "ConfigureAutostart").Attribute("Condition")!.Value);

        var taskNames = $"({AppIdentity.Id} {string.Join(' ', AppIdentity.LegacyAutostartNames)})";
        foreach (var action in new[] { "RemoveAutostart", "RemoveAutostartValue" })
        {
            Assert.Contains(taskNames, CustomAction(package, action).Attribute("ExeCommand")!.Value);
            Assert.Equal("REMOVE ~= \"ALL\" AND NOT UPGRADINGPRODUCTCODE", Sequenced(package, action).Attribute("Condition")!.Value);
        }

        var script = File.ReadAllText(Path.Combine(RepositoryFiles.Root, "installer", "Set-AutostartTask.ps1"));
        Assert.Contains($"$taskName = '{AppIdentity.Id}'", script);
        Assert.Contains($"$legacyTaskNames = @({string.Join(", ", AppIdentity.LegacyAutostartNames.Select(name => $"'{name}'"))})", script);
        Assert.Contains("-RunLevel Highest", script);
        Assert.Contains("-Argument '--tray'", script);
    }

    [Fact]
    public void InstallerIconContainsClassicWindowsIconFrames()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var icon = File.ReadAllBytes(Path.Combine(repositoryRoot,
            "src", "knuddels_hotkeys", "assets", "app-quickkeys-wpf.ico"));

        Assert.True(icon.Length > 6);
        var frameCount = BitConverter.ToUInt16(icon, 4);
        Assert.Equal((ushort)9, frameCount);

        for (var index = 0; index < frameCount; index++)
        {
            var entryOffset = 6 + (16 * index);
            var imageOffset = BitConverter.ToInt32(icon, entryOffset + 12);
            Assert.True(imageOffset >= 0 && imageOffset + 4 <= icon.Length);
            Assert.Equal(new byte[] { 40, 0, 0, 0 }, icon[imageOffset..(imageOffset + 4)]);
        }
    }

    private static XElement LoadPackage() =>
        XDocument.Load(Path.Combine(RepositoryFiles.Root, "installer", "Package.wxs")).Root!.Element(Wix + "Package")!;

    private static XElement CustomAction(XElement package, string id) =>
        package.Elements(Wix + "CustomAction").Single(action => (string?)action.Attribute("Id") == id);

    private static XElement Sequenced(XElement package, string id) =>
        package.Element(Wix + "InstallExecuteSequence")!.Elements(Wix + "Custom").Single(custom => (string?)custom.Attribute("Action") == id);
}
