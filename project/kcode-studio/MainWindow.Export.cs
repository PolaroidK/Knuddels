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
    private void ExportPreview()
    {
        var dialog = new SaveFileDialog { Filter = "PNG-Bild (*.png)|*.png", FileName = "KCode-Vorschau.png" };
        if (dialog.ShowDialog(this) != true) return;

        var target = (TargetProfile)_targetSelector.SelectedItem;
        var width = Math.Max(1, _preview.ActualWidth);
        var exportPreview = CreateRichTextBox(isReadOnly: true);
        exportPreview.Width = width;
        exportPreview.FontFamily = new FontFamily("Segoe UI");
        exportPreview.FontSize = 16;
        exportPreview.Background = _preview.Background;
        exportPreview.VerticalScrollBarVisibility = ScrollBarVisibility.Disabled;
        exportPreview.HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;
        exportPreview.Document = CloneDocument(_editor.Document, target);
        ApplyPreviewFormatting(exportPreview.Document, target);

        // The on-screen preview is deliberately limited and scrollable. Measure a
        // separate control without a height limit so the PNG contains every line.
        exportPreview.Measure(new Size(width, double.PositiveInfinity));
        var height = Math.Max(1, Math.Ceiling(exportPreview.DesiredSize.Height));
        exportPreview.Arrange(new Rect(0, 0, width, height));
        exportPreview.UpdateLayout();

        var bitmap = new RenderTargetBitmap((int)Math.Ceiling(width), (int)height, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(exportPreview);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var file = File.Create(dialog.FileName);
        encoder.Save(file);
    }
}
