using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

/// <summary>A visual reminder which deliberately never takes the target window's focus.</summary>
public partial class QuickkeyOverlayWindow : Window
{
    private const double WindowMargin = 14;

    public QuickkeyOverlayWindow()
    {
        InitializeComponent();
        SourceInitialized += ApplyNoActivateStyle;
    }

    public void ShowRows(TargetWindow target, IReadOnlyList<OverlayRow> rows)
    {
        if (rows.Count == 0)
        {
            HideOverlay();
            return;
        }
        RowsControl.ItemsSource = rows;
        if (!IsVisible)
        {
            Show();
        }
        UpdateLayout();
        PositionAtTarget(target);
    }

    public void HideOverlay()
    {
        if (IsVisible)
        {
            Hide();
        }
    }

    private void PositionAtTarget(TargetWindow target)
    {
        var workArea = System.Windows.Forms.Screen.FromHandle(target.Handle).WorkingArea;
        var bounds = target.Bounds.IsEmpty ? workArea : target.Bounds;
        var dpi = VisualTreeHelper.GetDpi(this);
        var workLeft = workArea.Left / dpi.DpiScaleX;
        var workTop = workArea.Top / dpi.DpiScaleY;
        var workRight = workArea.Right / dpi.DpiScaleX;
        var workBottom = workArea.Bottom / dpi.DpiScaleY;
        var width = ActualWidth;
        var height = ActualHeight;
        Left = Math.Max(workLeft, Math.Min((bounds.Right / dpi.DpiScaleX) - width - WindowMargin, workRight - width));
        Top = Math.Max(workTop, Math.Min((bounds.Top / dpi.DpiScaleY) + WindowMargin, workBottom - height));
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
