using System.IO;
using System.Windows;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace MischWerk.Musikredaktion.Services;

internal interface IAutostartRegistration
{
    bool Configured { get; set; }
    bool Enabled { get; set; }
}

internal sealed class TrayService : IDisposable
{
    private const string RunPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string PreferencesPath = @"Software\MischWerk\Musikredaktion";
    private const string ValueName = "MischWerk Musikredaktion";
    private readonly Forms.NotifyIcon _icon;
    private readonly Forms.ContextMenuStrip _menu;
    private readonly System.Drawing.Icon _image;

    private sealed class RegistryRegistration : IAutostartRegistration
    {
        public bool Configured
        {
            get { using var key = Registry.CurrentUser.OpenSubKey(PreferencesPath); return key?.GetValue("AutostartConfigured") is not null; }
            set { using var key = Registry.CurrentUser.CreateSubKey(PreferencesPath); key.SetValue("AutostartConfigured", value ? 1 : 0, RegistryValueKind.DWord); }
        }
        public bool Enabled
        {
            get => IsAutostartEnabled();
            set => SetAutostart(value);
        }
    }

    internal TrayService(Action showWindow, Action exit, bool configureAutostart, IAutostartRegistration? registration = null)
    {
        using var stream = Application.GetResourceStream(new Uri("/MischWerk.Musikredaktion;component/Assets/MischWerk-Freigestellt.ico", UriKind.Relative))!.Stream;
        using var original = new System.Drawing.Icon(stream);
        _image = (System.Drawing.Icon)original.Clone();
        _menu = new Forms.ContextMenuStrip();
        _menu.Items.Add("Öffnen", null, (_, _) => showWindow());
        if (configureAutostart)
        {
            registration ??= new RegistryRegistration();
            if (!registration.Configured)
            {
                registration.Enabled = true;
                registration.Configured = true;
            }
            else if (registration.Enabled)
            {
                // Nach einem Programmwechsel zeigt der aktive Autostart auf diese Kopie.
                registration.Enabled = true;
            }
            var autostart = new Forms.ToolStripMenuItem("Mit Windows starten") { Checked = registration.Enabled };
            autostart.Click += (_, _) =>
            {
                try { registration.Enabled = !autostart.Checked; autostart.Checked = registration.Enabled; }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Security.SecurityException)
                { new Views.NoticeWindow("Autostart nicht geändert", ex.Message).ShowDialog(); }
            };
            _menu.Items.Add(autostart);
        }
        _menu.Items.Add(new Forms.ToolStripSeparator());
        _menu.Items.Add("Beenden", null, (_, _) => exit());
        _icon = new Forms.NotifyIcon
        {
            Text = "MischWerk Musikredaktion", Icon = _image, ContextMenuStrip = _menu, Visible = true,
        };
        _icon.DoubleClick += (_, _) => showWindow();
    }

    internal static bool IsAutostartEnabled()
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunPath);
        return key?.GetValue(ValueName) is string value && !string.IsNullOrWhiteSpace(value);
    }

    internal static string AutostartCommand(string executablePath) => $"\"{executablePath}\" --tray";

    private static void SetAutostart(bool enabled)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunPath);
        if (enabled)
            key.SetValue(ValueName, AutostartCommand(Environment.ProcessPath!), RegistryValueKind.String);
        else
            key.DeleteValue(ValueName, throwOnMissingValue: false);
    }

    public void Dispose()
    {
        _icon.Visible = false;
        _icon.Dispose();
        _menu.Dispose();
        _image.Dispose();
    }
}
