using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using AntiExtremismusTool;
using AntiExtremismusTool.Core;

internal static class ScreenshotCapture
{
    public static int Run(App app, string outputPath)
    {
        var parent=Path.Combine(Aet.Testing.TestPaths.BuildRoot,"screenshot-tests");
        var directory=Path.Combine(parent,Guid.NewGuid().ToString("N"));
        var store=new KnowledgeStore(directory);
        var window=new MainWindow(store,useTray:false,useHotkey:false,hidden:false);
        try
        {
            var content=(FrameworkElement)window.Content;
            content.Measure(new Size(1230,900));content.Arrange(new Rect(0,0,1230,900));content.UpdateLayout();
            var input=(TextBox)window.FindName("Input");
            input.Text="Ich lehne Rassismus ab und möchte die Aussage sachlich einordnen.";
            var analyze=(Button)window.FindName("AnalyzeButton");
            analyze.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            var frame=new DispatcherFrame();var started=DateTime.UtcNow;
            var timer=new DispatcherTimer(DispatcherPriority.Background){Interval=TimeSpan.FromMilliseconds(10)};
            timer.Tick+=(_,_)=>{if(analyze.IsEnabled || DateTime.UtcNow-started>TimeSpan.FromSeconds(20))frame.Continue=false;};
            timer.Start();Dispatcher.PushFrame(frame);timer.Stop();
            if(!analyze.IsEnabled || ((TextBlock)window.FindName("DecisionLabel")).Text=="BEREIT")
                throw new InvalidOperationException("Die synthetische Einordnung wurde nicht abgeschlossen.");
            // Den tatsächlichen Fensterhintergrund mitnehmen, ohne ein Fenster zu zeigen.
            window.Content=null;
            var surface=new Border { Background=(Brush)app.FindResource("Canvas"),Child=content };
            TextElement.SetForeground(surface,window.Foreground);
            TextElement.SetFontFamily(surface,window.FontFamily);
            TextElement.SetFontSize(surface,window.FontSize);
            surface.Measure(new Size(1230,900));surface.Arrange(new Rect(0,0,1230,900));surface.UpdateLayout();
            if(window.IsVisible || File.Exists(store.FilePath))throw new InvalidOperationException("Aufnahme ist nicht ausreichend isoliert.");
            var bitmap=new RenderTargetBitmap(1230,900,96,96,PixelFormats.Pbgra32);bitmap.Render(surface);
            var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(bitmap));
            var target=Path.GetFullPath(outputPath);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            using var file=new FileStream(target,FileMode.CreateNew,FileAccess.Write);
            encoder.Save(file);
            Console.WriteLine("Echte WPF-Ansicht mit synthetischem Text aufgenommen; kein Fenster, Hotkey, Infobereich oder persönliches Profil verwendet.");
            return 0;
        }
        finally
        {
            window.Close();app.Shutdown();
            if(Directory.Exists(directory))Aet.Testing.TestCleanup.Recycle(directory,parent);
        }
    }
}
