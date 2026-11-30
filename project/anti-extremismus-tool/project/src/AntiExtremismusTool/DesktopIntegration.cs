using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Forms = System.Windows.Forms;
using Drawing = System.Drawing;

namespace AntiExtremismusTool;

internal sealed class DesktopIntegration : IDisposable
{
    private const int HotkeyId = 4107;
    private readonly HwndSource source;
    private readonly Forms.NotifyIcon? tray;
    private readonly Action show;
    private readonly bool registered;
    public bool HasTray => tray is not null;
    public bool HotkeyAvailable => registered;
    public static void Restore(Window window)
    {
        var handle = new WindowInteropHelper(window).Handle;
        if (handle == 0) return;
        _ = ShowWindow(handle, 9);
        _ = SetForegroundWindow(handle);
    }
    public static void SelfTest()
    {
        using var source = new HwndSource(new HwndSourceParameters("AET-Integrationstest") { Width=1, Height=1, WindowStyle=0 });
        const int testId=28317;
        if (!RegisterHotKey(source.Handle,testId,0x4003,0x87)) throw new InvalidOperationException("Die temporäre Test-Hotkeyregistrierung ist fehlgeschlagen.");
        try
        {
            using var image=System.Windows.Application.GetResourceStream(new Uri("pack://application:,,,/AntiExtremismusTool;component/Assets/aet.ico"))!.Stream;
            using var icon=new Drawing.Icon(image);
            if(icon.Width<16 || icon.Height<16) throw new InvalidOperationException("Das eingebettete Windows-Icon ist ungültig.");
        }
        finally { _=UnregisterHotKey(source.Handle,testId); }
    }
    public DesktopIntegration(Window window, bool useTray, bool useHotkey, Action show, Action exit)
    {
        this.show = show;
        source = HwndSource.FromHwnd(new WindowInteropHelper(window).Handle)!;
        source.AddHook(OnMessage);
        if (useHotkey) registered = RegisterHotKey(source.Handle, HotkeyId, 0x4000, 0x76);
        if (useTray)
        {
            using var image = System.Windows.Application.GetResourceStream(new Uri("pack://application:,,,/AntiExtremismusTool;component/Assets/aet.ico"))!.Stream;
            using var original = new Drawing.Icon(image);
            var menu = new Forms.ContextMenuStrip { ShowImageMargin = false, Renderer = new Forms.ToolStripProfessionalRenderer(new TrayColors(window)), ForeColor = Color(window,"Ink"), BackColor = Color(window,"Surface") };
            menu.Items.Add("AntiExtremismusTool öffnen", null, (_, _) => show());
            menu.Items.Add("Beenden", null, (_, _) => exit());
            tray = new Forms.NotifyIcon { Icon = (Drawing.Icon)original.Clone(), Text = "AntiExtremismusTool (AET) 1.0", ContextMenuStrip = menu, Visible = true };
            tray.DoubleClick += (_, _) => show();
        }
    }
    private nint OnMessage(nint hwnd, int message, nint wParam, nint lParam, ref bool handled)
    {
        if (message == 0x0312 && wParam == HotkeyId) { show(); handled = true; }
        return 0;
    }
    public void Dispose()
    {
        if (registered) _ = UnregisterHotKey(source.Handle, HotkeyId);
        if (!source.IsDisposed) source.RemoveHook(OnMessage);
        if (tray is not null) { tray.Visible = false; tray.Icon?.Dispose(); tray.ContextMenuStrip?.Dispose(); tray.Dispose(); }
    }
    private static Drawing.Color Color(Window window, string key)
    {
        var c = ((SolidColorBrush)window.FindResource(key)).Color;
        return Drawing.Color.FromArgb(c.R,c.G,c.B);
    }
    private sealed class TrayColors(Window window) : Forms.ProfessionalColorTable
    {
        public override Drawing.Color ToolStripDropDownBackground => Color(window,"Surface");
        public override Drawing.Color MenuBorder => Color(window,"Line");
        public override Drawing.Color MenuItemSelected => Color(window,"SurfaceRaised");
        public override Drawing.Color MenuItemBorder => Color(window,"Accent");
        public override Drawing.Color SeparatorDark => Color(window,"Line");
        public override Drawing.Color SeparatorLight => Color(window,"Line");
    }
    [DllImport("user32.dll", SetLastError=true)] private static extern bool RegisterHotKey(nint handle,int id,uint modifiers,uint key);
    [DllImport("user32.dll", SetLastError=true)] private static extern bool UnregisterHotKey(nint handle,int id);
    [DllImport("user32.dll")] private static extern bool ShowWindow(nint handle,int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(nint handle);
}
