using System.Windows;
using System.Windows.Controls;

namespace MischWerk.Verwaltung.Views;

public partial class WindowTitleBar : UserControl
{
    public static readonly DependencyProperty CaptionProperty = DependencyProperty.Register(nameof(Caption), typeof(string), typeof(WindowTitleBar), new PropertyMetadata(""));
    public static readonly DependencyProperty ShowMinimizeProperty = DependencyProperty.Register(nameof(ShowMinimize), typeof(bool), typeof(WindowTitleBar), new PropertyMetadata(true));
    public static readonly DependencyProperty ShowMaximizeProperty = DependencyProperty.Register(nameof(ShowMaximize), typeof(bool), typeof(WindowTitleBar), new PropertyMetadata(true));
    public string Caption { get => (string)GetValue(CaptionProperty); set => SetValue(CaptionProperty, value); }
    public bool ShowMinimize { get => (bool)GetValue(ShowMinimizeProperty); set => SetValue(ShowMinimizeProperty, value); }
    public bool ShowMaximize { get => (bool)GetValue(ShowMaximizeProperty); set => SetValue(ShowMaximizeProperty, value); }
    Window? _window;
    public WindowTitleBar()
    {
        InitializeComponent();
        Loaded += (_, _) => { _window = Window.GetWindow(this); if (_window is not null) _window.StateChanged += UpdateState; UpdateState(this, EventArgs.Empty); };
        Unloaded += (_, _) => { if (_window is not null) _window.StateChanged -= UpdateState; _window = null; };
    }
    void UpdateState(object? sender, EventArgs e)
    {
        var maximized = _window?.WindowState == WindowState.Maximized;
        MaximizeButton.Content = maximized ? "❐" : "□";
        MaximizeButton.ToolTip = maximized ? "Wiederherstellen" : "Maximieren";
        System.Windows.Automation.AutomationProperties.SetName(MaximizeButton, maximized ? "Wiederherstellen" : "Maximieren");
    }
    void Minimize_Click(object sender, RoutedEventArgs e) { if (Window.GetWindow(this) is { } window) SystemCommands.MinimizeWindow(window); }
    void Maximize_Click(object sender, RoutedEventArgs e)
    {
        if (Window.GetWindow(this) is not { } window) return;
        if (window.WindowState == WindowState.Maximized) SystemCommands.RestoreWindow(window); else SystemCommands.MaximizeWindow(window);
    }
    void Close_Click(object sender, RoutedEventArgs e) => Window.GetWindow(this)?.Close();
}
