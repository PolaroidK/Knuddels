using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    sealed record AcceptanceEvidence(string Area, string Check, bool? Passed, object Details);
    static readonly List<AcceptanceEvidence> AcceptanceResults = [];
    static void Evidence(string area, string check, bool? passed, object details)
    {
        AcceptanceResults.Add(new(area, check, passed, details));
        Console.WriteLine($"{(passed == true ? "OK" : passed == false ? "BEFUND" : "GRENZE")}: {area} · {check} · {JsonSerializer.Serialize(details)}");
    }
    static int AcceptanceThreadAudit()
    {
        int result = 2; Exception? error = null;
        var thread = new Thread(() => { try { result = AcceptanceAudit(); } catch (Exception ex) { error = ex; } });
        thread.SetApartmentState(ApartmentState.STA); thread.Start(); thread.Join();
        if (error is not null) throw error; return result;
    }
    static int AcceptanceAudit()
    {
        // Der Prüfprozess verwendet einen eigenen, niemals eingeblendeten Windows-Desktop.
        nint original = AcceptanceNative.GetThreadDesktop(AcceptanceNative.GetCurrentThreadId());
        nint desktop = AcceptanceNative.CreateDesktop("MischWerk-Abnahme-" + Guid.NewGuid().ToString("N"), 0, 0, 0, 0x10000000, 0);
        if (desktop == 0 || !AcceptanceNative.SetThreadDesktop(desktop)) throw new System.ComponentModel.Win32Exception();
        Evidence("Isolation", "Eigener Windows-Desktop ohne Umschalten des Nutzerdesktops", true, new { SeparateDesktop = true });
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        try
        {
            var backend = new PreviewBackend();
            var main = PreviewWindow(backend, "future", Path.Combine(_root, "Abnahme"));
            ShowOffscreen(main);
            PumpUntil(() => main.IsLoaded && main.MusicSync.IsBusy is false, "Das isolierte Fenster lädt nicht.");
            try
            {
                var monitors = AcceptanceNative.Monitors();
                Evidence("Mehrmonitor", "Tatsächlich vorhandene Bildschirme", monitors.Count >= 2 ? true : null, monitors.Select(monitor => new {monitor.Index,monitor.Left,monitor.Top,monitor.Width,monitor.Height,monitor.Scale}).ToArray());
                foreach (var monitor in monitors)
                {
                    var handle = new WindowInteropHelper(main).Handle;
                    main.Opacity = 0;
                    AcceptanceNative.SetWindowPos(handle, 0, monitor.Left + 30, monitor.Top + 30, Math.Min(1180, monitor.Width - 60), Math.Min(720, monitor.Height - 60), 0x0014);
                    app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                    var actual = AcceptanceNative.MonitorFromWindow(handle, 2);
                    Evidence("Mehrmonitor", "Fenster auf Monitor " + monitor.Index, actual == monitor.Handle,
                        new { WindowDpi = AcceptanceNative.GetDpiForWindow(handle), monitor.Scale, SameMonitor = actual == monitor.Handle });
                }
                main.Left = main.Top = -30000;
                main.Opacity = 1;
                var routes = new[] { "RequesterNavButton", "InventoryNavButton", "MusikDownloadNavButton", "LibraryReviewNavButton", "AufbereitungNavButton", "MusikSchnittNavButton", "SettingsNavButton" };
                foreach (string route in routes)
                {
                    Click(main, route);
                    PumpUntil(() => !Control<AufbereitungView>(main, "AufbereitungWorkspaceView").IsBusy && !Control<MusikSchnittView>(main, "MusikSchnittWorkspaceView").IsBusy,
                        "Arbeitsbereich lädt nicht.");
                    app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle); main.UpdateLayout();
                    var navigationButton = Control<Button>(main, route); int keyboardClicks = 0; RoutedEventHandler keyboardClick = (_, _) => keyboardClicks++; navigationButton.Click += keyboardClick; navigationButton.Focus(); AcceptanceNative.PostKey(new WindowInteropHelper(main).Handle, 32); app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle); navigationButton.Click -= keyboardClick; Evidence("Tastatur", route + ": Leertaste über Windows-Nachrichten", keyboardClicks == 1, new { Clicks = keyboardClicks });
                    var controls = PublicControls(main).ToArray();
                    var unnamed = controls.Where(control => string.IsNullOrWhiteSpace(UIElementAutomationPeer.CreatePeerForElement(control)?.GetName())).Select(Describe).ToArray();
                    Evidence("UI-Automation", route + ": zugängliche Namen", unnamed.Length == 0, new { Inspected = controls.Length, MissingNames = unnamed });
                    var keyboard = controls.Where(control => control.IsEnabled && control.IsTabStop && control is not DataGridColumnHeader && (control is not TabItem tab || tab.IsSelected)).ToArray();
                    if (keyboard.Length > 0)
                    {
                        keyboard[0].Focus();
                        var reached = new HashSet<DependencyObject>();
                        for (int index = 0; index < Math.Max(80, keyboard.Length * 5); index++)
                        {
                            if (Keyboard.FocusedElement is UIElement focused) { reached.Add(focused); focused.MoveFocus(new TraversalRequest(FocusNavigationDirection.Next)); }
                            else break;
                            app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                        }
                        var missed = keyboard.Where(control => !reached.Contains(control)).Select(Describe).ToArray();
                        Evidence("Tastatur", route + ": WPF-Tabreihenfolge", missed.Length == 0,
                            new { Expected = keyboard.Length, Reached = reached.Count, Missing = missed, NativeKeyboardFocus = Keyboard.FocusedElement is not null });
                        if (Keyboard.FocusedElement is UIElement previousFocused)
                            Evidence("Tastatur", route + ": Rückwärtsnavigation", previousFocused.MoveFocus(new TraversalRequest(FocusNavigationDirection.Previous)), previousFocused.GetType().Name);
                    }
                    foreach (double scale in new[] { 1d, 1.25, 1.5, 1.75, 2d })
                    {
                        // Layoutsimulation des vorhandenen Konstruktionsvertrags bei 1920 × 1080 Pixeln.
                        double width = Math.Min(1180, 1920 / scale - 32), height = Math.Min(720, 1032 / scale - 32);
                        main.MinWidth = Math.Min(1000, width); main.MinHeight = Math.Min(680, height);
                        main.Width = width; main.Height = height; main.UpdateLayout(); app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle); main.UpdateLayout();
                        var outside = PublicControls(main).Where(control => control.IsEnabled && Outside(control, main)).Select(Describe).ToArray();
                        Evidence("DPI-Layoutsimulation", route + $": {scale:P0}", outside.Length == 0, new { Width = width, Height = height, Outside = outside });
                    }
                }
                main.Width = 1180; main.Height = 720; main.UpdateLayout();
                TablePresentationAudit();
                QualityUiAudit();
                var dialog = new DownloadLinksWindow { Owner = main, ShowActivated = true, ShowInTaskbar = false, WindowStartupLocation = WindowStartupLocation.Manual, Left = -30000, Top = -30000 };
                app.Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
                {
                    bool ownerEnabled = AcceptanceNative.IsWindowEnabled(new WindowInteropHelper(main).Handle);
                    Evidence("Dialog", "Modaler Dialog hält Fokus und sperrt sein Hauptfenster", Keyboard.FocusedElement == Control<TextBox>(dialog, "LinksInput") && !ownerEnabled, new { OwnerNativeEnabled = ownerEnabled });
                    AcceptanceNative.PostKey(new WindowInteropHelper(dialog).Handle, 27); app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                    Evidence("Dialog", "Escape schließt über Windows-Nachrichten den modalen Dialog", !dialog.IsVisible, "WM_KEYDOWN/WM_KEYUP");
                    if (dialog.IsVisible) dialog.Close();
                }));
                dialog.ShowDialog();
                Evidence("Dialog", "Abbrechen schließt das Mehrfachlinkfenster ohne Download", !dialog.IsVisible, new { Pending = Control<MusikDownloadView>(main, "MusikDownloadWorkspaceView").Workspace?.Jobs.Count });
                using var identity = backend.Identity(Path.Combine(_root, "Synthetische-Anmeldung"));
                var login = new LoginWindow(identity) { Owner = main, ShowInTaskbar = false, WindowStartupLocation = WindowStartupLocation.Manual, Left = -30000, Top = -30000 };
                app.Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
                {
                    var email = Control<TextBox>(login, "EmailInput");
                    var password = Control<PasswordBox>(login, "PasswordInput");
                    Evidence("Anmeldung", "E-Mail-Feld besitzt einen zugänglichen Namen", UIElementAutomationPeer.CreatePeerForElement(email)?.GetName() == "E-Mail-Adresse", "Synthetischer Anmeldedialog");
                    var passwordPeer = UIElementAutomationPeer.CreatePeerForElement(password);
                    Evidence("Anmeldung", "Passwortfeld ist benannt und als geschützt ausgezeichnet", passwordPeer?.GetName() == "Passwort" && passwordPeer.IsPassword(), "Keine persönlichen Zugangsdaten");
                    email.Text = "redaktion@example.invalid"; password.Password = "vorschau";
                    email.Focus(); AcceptanceNative.PostKey(new WindowInteropHelper(login).Handle, 9);
                    app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                    Evidence("Anmeldung", "Tab erreicht das Passwortfeld über Windows-Nachrichten", Keyboard.FocusedElement == password, "WM_KEYDOWN/WM_KEYUP");
                    AcceptanceNative.PostKey(new WindowInteropHelper(login).Handle, 13);
                    app.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                    Evidence("Anmeldung", "Enter bestätigt die synthetische Anmeldung", login.Session is not null && !login.IsVisible, "Ausschließlich lokaler In-Memory-Transport");
                    if (login.IsVisible) login.Close();
                }));
                login.ShowDialog();
                Evidence("Bildschirmleser", "Vollständige hörbare Screenreader-Abnahme", null,
                    "Geprüft sind die tatsächlichen WPF-Automation-Peers; eine vollständige hörbare Prüfung mit einem Bildschirmleser bleibt gesondert erforderlich.");
                Evidence("DPI", "Abweichende tatsächliche Monitor-Skalierungen", monitors.Select(monitor => monitor.Scale).Distinct().Count() > 1 ? true : null,
                    "Monitorwechsel ist real geprüft; zusätzliche Skalierungswerte sind Layoutsimulationen, keine umgestellte Windows-Anzeige.");
            }
            finally { main.Close(); }
        }
        catch (Exception ex) { Evidence("Prüflauf", "Ausführung", false, ex.ToString()); }
        finally
        {
            app.Shutdown();
            string result = TestPaths.BuildPath("acceptance-ui-result.json");
            File.WriteAllText(result, JsonSerializer.Serialize(AcceptanceResults, new JsonSerializerOptions { WriteIndented = true }));
            // Kein SwitchDesktop und keine Änderung von DPI, Monitoren oder Nutzerprofil.
            if (AcceptanceNative.SetThreadDesktop(original)) AcceptanceNative.CloseDesktop(desktop);
        }
        Console.WriteLine("Abnahmebericht: build/acceptance-ui-result.json");
        return AcceptanceResults.Any(result => result.Passed == false) ? 1 : 0;
    }
    static IEnumerable<Control> PublicControls(DependencyObject root) => VisualChildren<Control>(root).Where(control =>
        control.IsVisible && control.ActualWidth > 0 && control.ActualHeight > 0 && !control.Name.StartsWith("PART_", StringComparison.Ordinal)
        && (control is TextBox or PasswordBox or ComboBox or TabItem || control is ButtonBase && (control.Name.Length > 0 || (control as ContentControl)?.Content is string)));
    static string Describe(Control control) => control.GetType().Name + ":" + control.Name + ":" + (control is ButtonBase ? (control as ContentControl)?.Content?.ToString() : "");
    static bool Outside(FrameworkElement element, Window window)
    {
        Point point = element.TranslatePoint(new Point(0, 0), window);
        return point.X < -1 || point.Y < -1 || point.X + element.ActualWidth > window.ActualWidth + 1 || point.Y + element.ActualHeight > window.ActualHeight + 1;
    }
}

internal static class AcceptanceNative
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] internal static extern nint CreateDesktop(string name, nint device, nint devmode, int flags, uint access, nint security);
    [DllImport("user32.dll", SetLastError = true)] internal static extern bool SetThreadDesktop(nint desktop);
    [DllImport("user32.dll")] internal static extern nint GetThreadDesktop(uint thread);
    [DllImport("kernel32.dll")] internal static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] internal static extern bool CloseDesktop(nint desktop);
    [DllImport("user32.dll")] static extern bool PostMessage(nint window, uint message, nint key, nint flags);
    internal static void PostKey(nint window, int key) { PostMessage(window, 0x100, key, 1); PostMessage(window, 0x101, key, unchecked((nint)0xC0000001)); }
    [DllImport("user32.dll")] internal static extern uint GetDpiForWindow(nint window);
    [DllImport("user32.dll")] internal static extern nint MonitorFromWindow(nint window, uint flags);
    [DllImport("user32.dll")] internal static extern bool IsWindowEnabled(nint window);
    [DllImport("user32.dll")] internal static extern bool SetWindowPos(nint window, nint after, int x, int y, int width, int height, uint flags);
    delegate bool MonitorCallback(nint monitor, nint dc, nint rectangle, nint data);
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(nint dc, nint clip, MonitorCallback callback, nint data);
    [StructLayout(LayoutKind.Sequential)] struct Rect { internal int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct Info { internal uint Size; internal Rect Monitor, Work; internal uint Flags; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(nint monitor, ref Info info);
    [DllImport("shcore.dll")] static extern int GetScaleFactorForMonitor(nint monitor, out int scale);
    internal sealed record Monitor(int Index, nint Handle, int Left, int Top, int Width, int Height, int Scale);
    internal static List<Monitor> Monitors()
    {
        List<Monitor> monitors = [];
        EnumDisplayMonitors(0, 0, (monitor, _, _, _) =>
        {
            var info = new Info { Size = (uint)Marshal.SizeOf<Info>() };
            if (GetMonitorInfo(monitor, ref info)) { GetScaleFactorForMonitor(monitor, out int scale); monitors.Add(new(monitors.Count + 1, monitor, info.Work.Left, info.Work.Top, info.Work.Right - info.Work.Left, info.Work.Bottom - info.Work.Top, scale)); }
            return true;
        }, 0);
        return monitors;
    }
}
