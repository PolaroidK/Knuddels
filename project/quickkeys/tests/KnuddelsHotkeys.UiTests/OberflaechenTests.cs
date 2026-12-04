using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Media;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.UiTests;

/// <summary>Stufe 3: Ressourcen, Reiter, Farbflächen und Bindungen der echten, nie angezeigten Fenster.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaechenTests
{
    [Fact]
    public void ApplicationIconCanBeLoadedUsingTheProductionPackUri() => WpfHost.Run(() =>
    {
        foreach (var name in new[] { "app-quickkeys-wpf.ico", "app-quickkeys-wpf.png" })
        {
            using var stream = Application.GetResourceStream(new Uri(
                "/KnuddelsQuickKeys;component/src/knuddels_hotkeys/assets/" + name, UriKind.Relative))?.Stream;
            Assert.NotNull(stream);
            Assert.True(stream.Length > 0, name);
        }
    });

    [Fact]
    public void MainWindowShowsQuickKeysHelperAndSettingsTabsOnDarkBackground() => WpfHost.Run(() =>
    {
        var window = MainWindow.CreatePreview();
        try
        {
            var background = (Brush)Application.Current.FindResource("Brush.Background");
            Assert.Same(background, window.Background);
            var tabs = Descendants<TabControl>(window).First();
            Assert.Equal(["QuickKeys", "Tastaturhelfer", "Einstellungen"], Headers(tabs));
            var settings = tabs.Items.OfType<TabItem>().Last();
            var segments = Assert.IsType<TabControl>(settings.Content);
            Assert.Equal(["Allgemein", "Textbausteine"], Headers(segments));
            // Die Verwaltung der Textbausteine liegt nur in den Einstellungen, nicht in der Übersicht.
            var management = segments.Items.OfType<TabItem>().Last();
            Assert.Contains(Descendants<TextBlock>((DependencyObject)management.Content), text => text.Text == "Textbausteine verwalten");
            Assert.DoesNotContain(Descendants<TextBlock>((DependencyObject)tabs.Items.OfType<TabItem>().First().Content),
                text => text.Text == "Textbausteine verwalten");
        }
        finally { window.Close(); }
    });

    [Fact]
    public void ReadOnlyEnterColumnUsesOneWayBinding() => WpfHost.Run(() =>
    {
        var window = MainWindow.CreatePreview();
        try
        {
            var grid = (DataGrid)window.FindName("SnippetGrid");
            Assert.True(grid.IsReadOnly);
            var enter = grid.Columns.OfType<DataGridCheckBoxColumn>().Single();
            var binding = Assert.IsType<Binding>(enter.Binding);
            Assert.Equal(nameof(Snippet.SendEnter), binding.Path.Path);
            Assert.Equal(BindingMode.OneWay, binding.Mode);
        }
        finally { window.Close(); }
    });

    [Fact]
    public void SnippetEditorUsesTheDarkApplicationSurface() => WpfHost.Run(() =>
    {
        var editor = new SnippetEditorWindow(DefaultSnippets.Create()[0]);
        try
        {
            Assert.Same(Application.Current.FindResource("Brush.Background"), editor.Background);
            Assert.Same(Application.Current.FindResource("Brush.Text"), editor.Foreground);
        }
        finally { editor.Close(); }
    });

    private static string[] Headers(TabControl tabs) => tabs.Items.OfType<TabItem>().Select(tab => (string)tab.Header).ToArray();

    /// <summary>Durchsucht den logischen Baum; die Fenster werden nie angezeigt und haben keinen sichtbaren Baum.</summary>
    private static IEnumerable<T> Descendants<T>(DependencyObject parent) where T : DependencyObject
    {
        foreach (var child in LogicalTreeHelper.GetChildren(parent).OfType<DependencyObject>())
        {
            if (child is T match) yield return match;
            foreach (var nested in Descendants<T>(child)) yield return nested;
        }
    }
}
