using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class ApplicationResourceTests
{
    [TestMethod]
    public void ApplicationIconCanBeLoadedUsingTheProductionPackUri()
    {
        using var icon = System.Windows.Application.GetResourceStream(new Uri(
            "/KnuddelsQuickKeys;component/src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico", UriKind.Relative))?.Stream;
        using var logo = System.Windows.Application.GetResourceStream(new Uri(
            "/KnuddelsQuickKeys;component/src/knuddels_hotkeys/assets/app-quickkeys-wpf.png", UriKind.Relative))?.Stream;

        Assert.IsNotNull(icon);
        Assert.IsTrue(icon.Length > 0);
        Assert.IsNotNull(logo);
        Assert.IsTrue(logo.Length > 0);
    }

    [TestMethod]
    public void ReadOnlyEnterColumnUsesOneWayBinding()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var markup = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "MainWindow.xaml"));

        StringAssert.Contains(markup,
            "Binding=\"{Binding SendEnter, Mode=OneWay}\"");
    }

    [TestMethod]
    public void MainWindowUsesQuickKeysAndSettingsTabsOnDarkBackground()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var markup = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "MainWindow.xaml"));

        StringAssert.Contains(markup, "TabItem Header=\"QuickKeys\"");
        StringAssert.Contains(markup, "TabItem Header=\"Einstellungen\"");
        StringAssert.Contains(markup, "Background=\"{StaticResource Brush.Background}\"");
        StringAssert.Contains(markup, "Alt gedrückt halten: QuickKey-Merkhilfe");
        StringAssert.Contains(markup, "TabItem Header=\"Textbausteine\"");
        StringAssert.Contains(markup, "Test in 3 Sek.");
        StringAssert.Contains(markup, "Immer im Vordergrund");
        Assert.IsTrue(markup.IndexOf("Textbausteine verwalten", StringComparison.Ordinal) >
            markup.IndexOf("TabItem Header=\"Einstellungen\"", StringComparison.Ordinal));
    }

    [TestMethod]
    public void QuickkeyOverviewKeepsCardsReadableInsteadOfCompressingThem()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var markup = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "MainWindow.xaml"));
        var resources = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "App.xaml"));

        StringAssert.Contains(markup,
            "VerticalScrollBarVisibility=\"Auto\" HorizontalScrollBarVisibility=\"Disabled\"");
        StringAssert.Contains(markup, "MinHeight=\"76\"");
        StringAssert.Contains(markup, "TextTrimming=\"WordEllipsis\"");
        StringAssert.Contains(resources, "UseLayoutRounding\" Value=\"True\"");
        StringAssert.Contains(resources, "SnapsToDevicePixels\" Value=\"True\"");
        StringAssert.Contains(resources,
            "TargetName=\"ButtonBorder\" Property=\"BorderBrush\" Value=\"{StaticResource Brush.Accent}\"");
    }

    [TestMethod]
    public void SnippetSelectionUsesTheDarkApplicationPalette()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var markup = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "MainWindow.xaml"));

        StringAssert.Contains(markup, "SystemColors.HighlightBrushKey");
        StringAssert.Contains(markup, "SystemColors.InactiveSelectionHighlightBrushKey");
        StringAssert.Contains(markup, "Color.Selection");
    }

    [TestMethod]
    public void SnippetEditorUsesAnExplicitDarkContentSurface()
    {
        var repositoryRoot = RepositoryFiles.Root;
        var markup = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "SnippetEditorWindow.xaml"));
        var resources = File.ReadAllText(Path.Combine(repositoryRoot,
            "project", "src", "knuddels_hotkeys", "App.xaml"));

        StringAssert.Contains(markup, "Background=\"{StaticResource Brush.Background}\"");
        StringAssert.Contains(markup, "Foreground=\"{StaticResource Brush.Dim}\"");
        Assert.IsFalse(resources.Contains(
            "TargetName=\"TabBorder\" Property=\"Background\" Value=\"{StaticResource Brush.SurfaceAlt}\"",
            StringComparison.Ordinal));
    }
}
