using System.IO;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        var directory = Path.GetFullPath(args.Single());
        var source = new BitmapImage(); source.BeginInit(); source.UriSource = new Uri(Path.Combine(directory,"aet-source.png")); source.CacheOption = BitmapCacheOption.OnLoad; source.EndInit(); source.Freeze();
        byte[] Render(int size)
        {
            var visual = new DrawingVisual();
            using (var drawing = visual.RenderOpen()) drawing.DrawImage(source,new Rect(0,0,size,size));
            var bitmap = new RenderTargetBitmap(size,size,96,96,PixelFormats.Pbgra32); bitmap.Render(visual);
            var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap));
            using var output = new MemoryStream(); encoder.Save(output); return output.ToArray();
        }
        File.WriteAllBytes(Path.Combine(directory,"aet.png"),Render(512));
        int[] sizes = [16,24,32,48,64,128,256]; var frames = sizes.Select(Render).ToArray();
        using var writer = new BinaryWriter(File.Create(Path.Combine(directory,"aet.ico")));
        writer.Write((ushort)0);writer.Write((ushort)1);writer.Write((ushort)sizes.Length);
        var offset = 6 + 16*sizes.Length;
        for (var i=0;i<sizes.Length;i++)
        {
            writer.Write((byte)(sizes[i]==256?0:sizes[i]));writer.Write((byte)(sizes[i]==256?0:sizes[i]));writer.Write((byte)0);writer.Write((byte)0);
            writer.Write((ushort)1);writer.Write((ushort)32);writer.Write(frames[i].Length);writer.Write(offset);offset+=frames[i].Length;
        }
        foreach(var frame in frames) writer.Write(frame);
        Console.WriteLine("Logo und Windows-Icon aus derselben Bildquelle erzeugt.");
    }
}
