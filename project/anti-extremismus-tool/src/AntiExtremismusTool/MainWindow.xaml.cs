using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using AntiExtremismusTool.Core;
using AntiExtremismusTool.Design;

namespace AntiExtremismusTool;

public partial class MainWindow : Window
{
    private readonly AnalysisEngine engine = new();
    private readonly KnowledgeStore store;
    private readonly CancellationTokenSource shutdown = new();
    private DesktopIntegration? desktop;
    private KnowledgeSnapshot? knowledge;
    private bool busy;
    private bool exitRequested;
    private bool disposed;
    public MainWindow(KnowledgeStore store, bool useTray, bool useHotkey, bool hidden)
    {
        this.store = store;
        InitializeComponent();
        SourceInitialized += (_, _) =>
        {
            WindowTheme.Apply(this);
            desktop = new(this, useTray, useHotkey, ShowAndFocus, () => { exitRequested = true; Close(); });
            StatusText.Text = engine.BaseRuleCount + " Basisregeln geladen." + (useHotkey && !desktop.HotkeyAvailable ? " F7 ist bereits belegt; das Fenster über das Infobereichssymbol öffnen." : " Bereit für deine Prüfung.");
        };
        ContentRendered += (_, _) => { if (hidden && desktop?.HasTray == true) HideToTray(); else Input.Focus(); };
        PreviewKeyDown += OnKeyDown;
        Closing += OnClosing;
        Closed += (_, _) => { disposed = true; shutdown.Cancel(); desktop?.Dispose(); shutdown.Dispose(); };
    }
    public void ShowAndFocus()
    {
        Show(); WindowState = WindowState.Normal;
        DesktopIntegration.Restore(this); Input.Focus();
    }
    private void HideToTray() => Hide();
    private void ExitApplication(object sender, RoutedEventArgs e) { exitRequested = true; Close(); }
    private void OnClosing(object? sender, CancelEventArgs e)
    {
        if (!exitRequested && desktop?.HasTray == true) { e.Cancel = true; HideToTray(); }
    }
    private void OnKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape && EditorOverlay.Visibility == Visibility.Visible) { HideOverlays(); e.Handled = true; }
        else if (e.Key == Key.Escape && ManagerOverlay.Visibility == Visibility.Visible)
        {
            if (RemovalConfirmation.Visibility == Visibility.Visible) RemovalConfirmation.Visibility = Visibility.Collapsed;
            else HideOverlays();
            e.Handled = true;
        }
        else if (e.Key == Key.Enter && Keyboard.Modifiers == ModifierKeys.Control && Workspace.IsEnabled && !busy)
        { e.Handled = true; Analyze(sender, e); }
    }
}
