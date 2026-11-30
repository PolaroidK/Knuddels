using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Text;

if (args.Length is not (2 or 3)) throw new ArgumentException("Aufruf: BrandAssets <PNG-Quelle> <ICO-Ziel> [Setup-PNG]");
using var source = new Bitmap(args[0]);
int[] sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
var frames = new List<byte[]>();
foreach (var size in sizes)
{
    using var image = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (var graphics = Graphics.FromImage(image))
    {
        graphics.CompositingMode = CompositingMode.SourceCopy;
        graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
        graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
        graphics.DrawImage(source, new Rectangle(0, 0, size, size));
    }
    using var memory = new MemoryStream();
    using var writer = new BinaryWriter(memory, Encoding.UTF8, leaveOpen: true);
    var maskStride = ((size + 31) / 32) * 4;
    writer.Write(40); writer.Write(size); writer.Write(size * 2);
    writer.Write((ushort)1); writer.Write((ushort)32); writer.Write(0);
    writer.Write((size * size * 4) + (maskStride * size));
    writer.Write(0); writer.Write(0); writer.Write(0); writer.Write(0);
    for (var y = size - 1; y >= 0; y--)
        for (var x = 0; x < size; x++)
        {
            var pixel = image.GetPixel(x, y);
            writer.Write(pixel.B); writer.Write(pixel.G); writer.Write(pixel.R); writer.Write(pixel.A);
        }
    for (var y = size - 1; y >= 0; y--)
    {
        var mask = new byte[maskStride];
        for (var x = 0; x < size; x++)
            if (image.GetPixel(x, y).A == 0) mask[x / 8] |= (byte)(0x80 >> (x % 8));
        writer.Write(mask);
    }
    frames.Add(memory.ToArray());
}
var target = Path.GetFullPath(args[1]);
Directory.CreateDirectory(Path.GetDirectoryName(target)!);
using var file = File.Create(target);
using var output = new BinaryWriter(file);
output.Write((ushort)0); output.Write((ushort)1); output.Write((ushort)sizes.Length);
var offset = 6 + (16 * sizes.Length);
for (var i = 0; i < sizes.Length; i++)
{
    output.Write((byte)(sizes[i] == 256 ? 0 : sizes[i]));
    output.Write((byte)(sizes[i] == 256 ? 0 : sizes[i]));
    output.Write((byte)0); output.Write((byte)0);
    output.Write((ushort)1); output.Write((ushort)32);
    output.Write(frames[i].Length); output.Write(offset);
    offset += frames[i].Length;
}
foreach (var frame in frames) output.Write(frame);
Console.WriteLine("Neun Windows-ICO-Größen aus der unveränderten PNG-Quelle erzeugt.");
if (args.Length == 3)
{
    // Technische Einpassung in das Hochformat des Installers, ohne das Logo zu verzerren.
    using var panel = new Bitmap(480, 920, PixelFormat.Format32bppArgb);
    using (var graphics = Graphics.FromImage(panel))
    {
        graphics.Clear(Color.FromArgb(15, 19, 28));
        graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
        graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
        graphics.DrawImage(source, new Rectangle(40, 260, 400, 400));
    }
    var setupImage = Path.GetFullPath(args[2]);
    Directory.CreateDirectory(Path.GetDirectoryName(setupImage)!);
    panel.Save(setupImage, ImageFormat.Png);
}
