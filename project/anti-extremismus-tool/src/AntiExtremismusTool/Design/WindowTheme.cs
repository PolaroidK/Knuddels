using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;

namespace AntiExtremismusTool.Design;

internal static class WindowTheme
{
    public static void Apply(Window window)
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000)) return;
        var handle = new WindowInteropHelper(window).Handle;
        if (handle == 0) return;
        Set(handle, 20, 1); // DWMWA_USE_IMMERSIVE_DARK_MODE
        Set(handle, 34, Color(window, "Line")); // DWMWA_BORDER_COLOR
        Set(handle, 35, Color(window, "Canvas")); // DWMWA_CAPTION_COLOR
        Set(handle, 36, Color(window, "Ink")); // DWMWA_TEXT_COLOR
    }

    private static int Color(Window window, string resource)
    {
        var color = ((SolidColorBrush)window.FindResource(resource)).Color;
        return color.R | (color.G << 8) | (color.B << 16);
    }

    private static void Set(nint handle, int attribute, int value)
    {
        // Eine nicht verfügbare DWM-Darstellung darf die Anwendung nicht blockieren.
        _ = DwmSetWindowAttribute(handle, attribute, ref value, sizeof(int));
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(nint handle, int attribute, ref int value, int size);
}
