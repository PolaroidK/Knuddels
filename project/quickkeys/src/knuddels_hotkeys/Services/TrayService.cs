using System.Drawing;
using System.Windows;
using Forms = System.Windows.Forms;

namespace KnuddelsHotkeys.Services;

/// <summary>Owns the Windows notification-area icon on the WPF UI thread.</summary>
public sealed class TrayService : IDisposable
{
    private readonly Forms.NotifyIcon _icon;
    private readonly Forms.ToolStripMenuItem _toggleHotkeys;

    public TrayService(Action showWindow, Action toggleHotkeys, Action restartApplication, Action exitApplication)
    {
        _toggleHotkeys = new Forms.ToolStripMenuItem("Hotkeys aktiv", null, (_, _) => toggleHotkeys());
        var menu = new Forms.ContextMenuStrip();
        menu.Items.Add("Fenster öffnen", null, (_, _) => showWindow());
        menu.Items.Add(_toggleHotkeys);
        menu.Items.Add("Neu starten", null, (_, _) => restartApplication());
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add("Beenden", null, (_, _) => exitApplication());

        _icon = new Forms.NotifyIcon
        {
            Icon = LoadIcon(),
            Text = "Knuddels QuickKeys",
            ContextMenuStrip = menu,
            Visible = true,
        };
        _icon.DoubleClick += (_, _) => showWindow();
        _icon.BalloonTipClicked += (_, _) => showWindow();
    }

    public void SetHotkeysActive(bool active)
    {
        _toggleHotkeys.Checked = active;
        _toggleHotkeys.Text = active ? "Hotkeys aktiv" : "Hotkeys pausiert";
    }

    public void ShowInfo(string text) => _icon.ShowBalloonTip(2500, "Knuddels QuickKeys", text, Forms.ToolTipIcon.Info);

    public void Dispose()
    {
        _icon.Visible = false;
        _icon.Dispose();
    }

    private static Icon LoadIcon()
    {
        var resource = System.Windows.Application.GetResourceStream(
            new Uri("/KnuddelsQuickKeys;component/src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico", UriKind.Relative));
        if (resource?.Stream is null)
        {
            return SystemIcons.Application;
        }
        using (resource.Stream)
        {
            return new Icon(resource.Stream, Forms.SystemInformation.SmallIconSize);
        }
    }
}
