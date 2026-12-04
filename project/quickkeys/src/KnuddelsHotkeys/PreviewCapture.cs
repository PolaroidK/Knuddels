using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace KnuddelsHotkeys;

/// <summary>Rendert die echte passive Ansicht ohne Desktop-Integration oder Nutzerdaten.</summary>
internal static class PreviewCapture
{
    internal static byte[] Render(bool clipboardTyping = false)
    {
        var window = MainWindow.CreatePreview();
        try
        {
            if (window.HasDesktopIntegration || window.IsVisible)
                throw new InvalidOperationException("Die Vorschau muss vollständig passiv bleiben.");
            var overview = (ItemsControl)window.FindName("QuickkeyOverview");
            if (overview.Items.Count != Core.AppConfiguration.Default.Snippets.Count)
                throw new InvalidOperationException("Die synthetische Übersicht ist unvollständig.");
            ((TextBlock)window.FindName("StatusTextBlock")).Text = "Vorschau mit Standardbausteinen · keine Hotkeys registriert";
            if (clipboardTyping) ((TabItem)window.FindName("ClipboardTypingTab")).IsSelected = true;
            var content = (FrameworkElement)window.Content;
            window.Content = null;
            var root = new Border { Child = content, Background = window.Background };
            TextElement.SetFontFamily(root, window.FontFamily);
            TextElement.SetFontSize(root, window.FontSize);
            TextElement.SetForeground(root, window.Foreground);
            root.Measure(new System.Windows.Size(1200, 900));
            root.Arrange(new Rect(0, 0, 1200, 900));
            root.UpdateLayout();
            var image = new RenderTargetBitmap(1200, 900, 96, 96, PixelFormats.Pbgra32);
            image.Render(root);
            var encoder = new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(image));
            using var stream = new MemoryStream();
            encoder.Save(stream);
            if (stream.Length < 10000) throw new InvalidOperationException("Unvollständige WPF-Aufnahme.");
            return stream.ToArray();
        }
        finally { window.Close(); }
    }

    internal static int Run(string[] args)
    {
        try
        {
            var image = Render(args[0] == "--capture-typing-preview");
            if (args[0] == "--self-test") Render(clipboardTyping: true);
            if (args.Length == 2 && args[0] is "--capture-preview" or "--capture-typing-preview")
            {
                var path = Path.GetFullPath(args[1]);
                if (!path.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
                    throw new ArgumentException("Ein neues PNG-Ziel wird benötigt.");
                using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write);
                stream.Write(image);
            }
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
