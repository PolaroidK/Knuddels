using System.Windows;

namespace KCodeStudio;

public sealed class App : System.Windows.Application
{
    [STAThread]
    public static int Main(string[] args)
    {
        try
        {
            var app = new App { ShutdownMode = ShutdownMode.OnMainWindowClose };
            if (args.SequenceEqual(new[] { "--self-test" }))
            {
                var window = new MainWindow();
                var content = (FrameworkElement)window.Content;
                content.Measure(new System.Windows.Size(1080, 800));
                content.Arrange(new Rect(0, 0, 1080, 800));
                content.UpdateLayout();
                var bitmap = new System.Windows.Media.Imaging.RenderTargetBitmap(1080, 800, 96, 96, System.Windows.Media.PixelFormats.Pbgra32);
                bitmap.Render(content);
                window.Close();
                return 0;
            }
            app.Run(new MainWindow());
            return 0;
        }
        catch (Exception error) when (args.SequenceEqual(new[] { "--self-test" }))
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
