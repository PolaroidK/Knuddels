using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

/// <summary>Reference for guarded team templates; it never receives focus.</summary>
public partial class TeamMenuWindow : Window
{
    private const double WindowMargin = 14;

    public TeamMenuWindow()
    {
        InitializeComponent();
        CommandsControl.ItemsSource = TeamCommands.All;
        SourceInitialized += ApplyNoActivateStyle;
    }

    public void ShowAt(TargetWindow target)
    {
        if (!IsVisible)
        {
            Show();
        }
        UpdateLayout();
        var workArea = System.Windows.Forms.Screen.FromHandle(target.Handle).WorkingArea;
        var bounds = target.Bounds.IsEmpty ? workArea : target.Bounds;
        var dpi = VisualTreeHelper.GetDpi(this);
        var workLeft = workArea.Left / dpi.DpiScaleX;
        var workTop = workArea.Top / dpi.DpiScaleY;
        var workRight = workArea.Right / dpi.DpiScaleX;
        var workBottom = workArea.Bottom / dpi.DpiScaleY;
        Left = Math.Max(workLeft, Math.Min((bounds.Right / dpi.DpiScaleX) - ActualWidth - WindowMargin, workRight - ActualWidth));
        Top = Math.Max(workTop, Math.Min((bounds.Top / dpi.DpiScaleY) + WindowMargin, workBottom - ActualHeight));
    }

    public void HideMenu()
    {
        if (IsVisible)
        {
            Hide();
        }
    }

    private void ApplyNoActivateStyle(object? sender, EventArgs eventArgs)
    {
        var source = (HwndSource?)PresentationSource.FromVisual(this);
        if (source is not null)
        {
            NativeMethods.MakeNonActivatingToolWindow(source.Handle);
        }
    }
}
