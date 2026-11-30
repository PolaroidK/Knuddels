using System.IO;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Threading;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Forms = System.Windows.Forms;
using Button = System.Windows.Controls.Button;
using Brushes = System.Windows.Media.Brushes;
using CheckBox = System.Windows.Controls.CheckBox;
using Clipboard = System.Windows.Clipboard;
using Color = System.Windows.Media.Color;
using ComboBox = System.Windows.Controls.ComboBox;
using ContextMenu = System.Windows.Controls.ContextMenu;
using DataObject = System.Windows.DataObject;
using FontFamily = System.Windows.Media.FontFamily;
using HorizontalAlignment = System.Windows.HorizontalAlignment;
using MenuItem = System.Windows.Controls.MenuItem;
using Orientation = System.Windows.Controls.Orientation;
using RichTextBox = System.Windows.Controls.RichTextBox;
using SaveFileDialog = Microsoft.Win32.SaveFileDialog;
using Size = System.Windows.Size;
using TextBox = System.Windows.Controls.TextBox;

namespace KCodeStudio;

public sealed partial class MainWindow
{
    private UIElement CreateLayout()
    {
        var root = new DockPanel();
        root.Children.Add(CreateHeader());
        DockPanel.SetDock(root.Children[^1], Dock.Top);
        root.Children.Add(CreateFooter());
        DockPanel.SetDock(root.Children[^1], Dock.Bottom);

        var content = new Grid { Margin = new Thickness(24, 16, 24, 8) };
        content.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1.05, GridUnitType.Star) });
        content.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        content.RowDefinitions.Add(new RowDefinition { Height = new GridLength(0.78, GridUnitType.Star) });
        content.Children.Add(CreateCard("1 · Text schreiben", "Text markieren und per Rechtsklick formatieren.", _editor, 0));
        content.Children.Add(CreateCard("2 · Live-Vorschau", "Die Vorschau übernimmt die Formatierungen direkt aus dem Dokument.", _preview, 1));
        content.Children.Add(CreateCard("3 · Erzeugter KCode", "Direkt kopierbar; die Dokumentformatierung bleibt unabhängig erhalten.", _kcodeOutput, 2, _outputDescription));
        root.Children.Add(content);
        return root;
    }

    private UIElement CreateHeader()
    {
        var panel = new DockPanel { Background = new SolidColorBrush(Color.FromRgb(20, 42, 76)), LastChildFill = true };
        var title = new StackPanel { Margin = new Thickness(24, 14, 24, 12) };
        title.Children.Add(new TextBlock { Text = "KCode Studio", FontSize = 26, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White });
        title.Children.Add(new TextBlock { Text = "Formatierungen bleiben im Dokument, bis du sie gezielt zurücksetzt.", Foreground = new SolidColorBrush(Color.FromRgb(216, 231, 250)) });
        panel.Children.Add(title);
        DockPanel.SetDock(title, Dock.Left);

        var controls = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(8) };
        controls.Children.Add(new TextBlock { Text = "Zielkontext", Foreground = Brushes.White, VerticalAlignment = VerticalAlignment.Center });
        controls.Children.Add(_targetSelector);
        panel.Children.Add(controls);
        return panel;
    }

    private UIElement CreateFooter()
    {
        var footer = new DockPanel { Margin = new Thickness(24, 0, 24, 16) };
        footer.Children.Add(_importKCodeToggle);
        DockPanel.SetDock(_importKCodeToggle, Dock.Left);
        var actions = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        actions.Children.Add(CreateButton("KCode kopieren", (_, _) => Clipboard.SetText(_kcodeOutput.Text), primary: true));
        actions.Children.Add(CreateButton("Vorschau als PNG", (_, _) => ExportPreview()));
        footer.Children.Add(actions);
        return footer;
    }

    private static RichTextBox CreateRichTextBox(bool isReadOnly) => new()
    {
        IsReadOnly = isReadOnly, AcceptsReturn = !isReadOnly, AcceptsTab = !isReadOnly,
        VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
        BorderThickness = new Thickness(0), Padding = new Thickness(12)
    };

    private Border CreateCard(string heading, string description, UIElement child, int row, TextBlock? descriptionBlock = null)
    {
        var card = new Border
        {
            Background = new SolidColorBrush(Color.FromRgb(20, 31, 52)), BorderBrush = new SolidColorBrush(Color.FromRgb(47, 67, 102)),
            BorderThickness = new Thickness(1), CornerRadius = new CornerRadius(10), Margin = new Thickness(0, 0, 0, 12), Padding = new Thickness(1)
        };
        var grid = new Grid();
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        grid.Children.Add(new TextBlock { Text = heading, Foreground = Brushes.White, FontWeight = FontWeights.SemiBold, FontSize = 15, Margin = new Thickness(14, 10, 14, 0) });
        var detail = descriptionBlock ?? new TextBlock { Foreground = new SolidColorBrush(Color.FromRgb(159, 183, 220)), FontSize = 12, Margin = new Thickness(14, 2, 14, 8) };
        detail.Text = description;
        Grid.SetRow(detail, 1);
        grid.Children.Add(detail);
        Grid.SetRow(child, 2);
        grid.Children.Add(child);
        card.Child = grid;
        Grid.SetRow(card, row);
        return card;
    }

    private Button CreateButton(string label, RoutedEventHandler handler, bool primary = false) => new Button()
    {
        Content = label, Margin = new Thickness(8, 0, 0, 0), Padding = new Thickness(10, 5, 10, 5),
        Background = primary ? new SolidColorBrush(Color.FromRgb(50, 119, 213)) : new SolidColorBrush(Color.FromRgb(41, 73, 119)),
        Foreground = Brushes.White, BorderBrush = new SolidColorBrush(Color.FromRgb(106, 148, 207)),
        Cursor = System.Windows.Input.Cursors.Hand
    }.Also(button => button.Click += handler);

}

file static class ControlExtensions
{
    public static T Also<T>(this T value, Action<T> action)
    {
        action(value);
        return value;
    }
}
