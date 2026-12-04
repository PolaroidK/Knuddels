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

public sealed partial class MainWindow : Window
{
    private readonly RichTextBox _editor = CreateRichTextBox(isReadOnly: false);
    private readonly RichTextBox _preview = CreateRichTextBox(isReadOnly: true);
    private readonly TextBox _kcodeOutput = new()
    {
        IsReadOnly = true, AcceptsReturn = true, TextWrapping = TextWrapping.Wrap,
        VerticalScrollBarVisibility = ScrollBarVisibility.Auto, FontFamily = new FontFamily("Cascadia Mono"),
        FontSize = 13, Background = new SolidColorBrush(Color.FromRgb(8, 14, 27)), Foreground = Brushes.White,
        BorderThickness = new Thickness(0), Padding = new Thickness(12)
    };
    private readonly ComboBox _targetSelector = new()
    {
        MinWidth = 360, Margin = new Thickness(12, 0, 0, 0),
        DisplayMemberPath = nameof(TargetProfile.Name)
    };
    private readonly TextBlock _outputDescription = new()
    {
        Foreground = new SolidColorBrush(Color.FromRgb(159, 183, 220)), FontSize = 12,
        Margin = new Thickness(14, 2, 14, 8), TextWrapping = TextWrapping.Wrap
    };
    private readonly CheckBox _importKCodeToggle = new()
    {
        Content = "KCode beim Einfügen automatisch erkennen",
        IsChecked = true,
        ToolTip = "Aktiv: Erkannte KCode-Formatierungen werden in bearbeitbaren Rohtext und gespeicherte Formatierungen umgewandelt. Normaler Text bleibt unverändert. Zum vollständigen Deaktivieren ausschalten.",
        Foreground = Brushes.White,
        VerticalAlignment = VerticalAlignment.Center
    };
    private readonly List<(MenuItem Item, string Feature)> _formatItems = [];
    private readonly List<(MenuItem Item, bool ReplaceMatching)> _fontSizeMenus = [];
    private TargetProfile? _fontSizeTarget;
    private MenuItem? _replaceMatchingFormatMenu;
    private bool _updating;
    private bool _normalizingEditor;
    private bool _importingKCode;

    public MainWindow()
    {
        Title = "KCode Studio";
        Width = 1080;
        Height = 850;
        MinWidth = 800;
        MinHeight = 680;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Background = new SolidColorBrush(Color.FromRgb(7, 11, 22));

        _editor.FontFamily = new FontFamily("Segoe UI");
        _editor.FontSize = 16;
        _editor.Foreground = Brushes.Black;
        _editor.Background = new SolidColorBrush(Color.FromRgb(255, 255, 255));
        _editor.ContextMenu = CreateFormatMenu();
        _editor.TextChanged += (_, _) =>
        {
            if (_importingKCode) return;
            NormalizeEditorAppearance();
            UpdateViews();
        };
        DataObject.AddPastingHandler(_editor, OnEditorPasting);

        _preview.FontFamily = new FontFamily("Segoe UI");
        _preview.FontSize = 16;
        // A read-only RichTextBox may still receive mouse-wheel and scrollbar input.
        // Disabling hit testing here made the live preview appear scrollable, but unusable.
        _preview.Focusable = false;
        _preview.Document.PagePadding = new Thickness(12);

        foreach (var target in TargetProfile.All) _targetSelector.Items.Add(target);
        _targetSelector.SelectedItem = TargetProfile.All.Single(profile => profile.Name == "Bot-Nachricht");
        _targetSelector.SelectionChanged += (_, _) => { UpdateFormatMenuAvailability(); UpdateViews(); };

        Content = CreateLayout();
        Loaded += (_, _) => { _editor.Focus(); UpdateViews(); };
    }

}
