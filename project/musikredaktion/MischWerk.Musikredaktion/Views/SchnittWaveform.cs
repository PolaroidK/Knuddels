using System.Globalization;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using MischWerk.MusikSchnitt;

namespace MischWerk.Musikredaktion.Views;

public sealed class SchnittWaveform : FrameworkElement
{
    public TrackAnalysis? Track { get; set; }
    public CutSuggestion? SelectedCut { get; set; }
    public event Action<double, double>? RangeSelected;
    public event Action<CutSuggestion>? CutAdjusted;
    public event Action? InvalidRange;
    double? dragStart;
    double dragEnd;
    int resize;
    Brush Brush(string name) => (Brush)FindResource(name);
    double TimeAt(double x) => Math.Clamp(x / Math.Max(1, ActualWidth), 0, 1) * (Track?.Duration ?? 0);
    public SchnittWaveform() { MinHeight = 60; Cursor = Cursors.Cross; ClipToBounds = true; Focusable = true; }

    protected override void OnRender(DrawingContext dc)
    {
        base.OnRender(dc);
        double width = ActualWidth, height = Math.Max(1, ActualHeight - 24), middle = height / 2;
        dc.DrawRoundedRectangle(Brush("BrandBlack"), new Pen(Brush("BrandLine"), 1), new Rect(0, 0, width, ActualHeight), 8, 8);
        if (Track?.Duration is not > 0 || Track.Peaks.Length == 0)
        {
            DrawText(dc, "Noch nicht analysiert", 12, middle - 8, "BrandMuted");
            return;
        }
        var wavePen = new Pen(Brush("BrandGoldMuted"), 1);
        for (int x = 0; x < width; x++)
        {
            int i = Math.Min(Track.Peaks.Length - 1, (int)(x * Track.Peaks.Length / Math.Max(1, width)));
            double amplitude = Track.Peaks[i] * Math.Max(1, middle - 8);
            dc.DrawLine(wavePen, new Point(x, middle - amplitude), new Point(x, middle + amplitude));
        }
        foreach (var cut in Track.Suggestions)
        {
            double a = cut.Start / Track.Duration * width, b = cut.End / Track.Duration * width;
            var fill = Brush("BrandGold").Clone(); fill.Opacity = cut.Enabled ? .30 : .09;
            var pen = new Pen(Brush(cut == SelectedCut ? "BrandCream" : "BrandGold"), cut == SelectedCut ? 2 : 1);
            if (!cut.Enabled) pen.DashStyle = DashStyles.Dash;
            dc.DrawRectangle(fill, pen, new Rect(a, 2, Math.Max(1, b - a), Math.Max(1, height - 4)));
            if (cut == SelectedCut)
            {
                double handle = cut.Start <= .005 ? b : a;
                dc.DrawRectangle(Brush("BrandCream"), null, new Rect(handle - 3, 5, 6, 14));
            }
        }
        if (dragStart is double start && resize == 0)
        {
            var fill = Brush("BrandGold").Clone(); fill.Opacity = .2;
            dc.DrawRectangle(fill, null, new Rect(Math.Min(start, dragEnd), 0, Math.Abs(start - dragEnd), height));
        }
        for (int i = 0; i <= 4; i++)
        {
            var text = Text(Format.Time(Track.Duration * i / 4), "BrandMuted");
            dc.DrawText(text, new Point(Math.Clamp(width * i / 4 - text.Width / 2, 0, Math.Max(0, width - text.Width)), height + 4));
        }
    }
    FormattedText Text(string text, string brush) => new(text, CultureInfo.CurrentCulture, FlowDirection.LeftToRight,
        new Typeface("Bahnschrift"), 11, Brush(brush), VisualTreeHelper.GetDpi(this).PixelsPerDip);
    void DrawText(DrawingContext dc, string text, double x, double y, string brush) => dc.DrawText(Text(text, brush), new Point(x, y));

    protected override void OnMouseLeftButtonDown(MouseButtonEventArgs e)
    {
        base.OnMouseLeftButtonDown(e);
        if (Track?.Duration is not > 0) return;
        double x = e.GetPosition(this).X;
        resize = 0;
        if (SelectedCut is { } cut)
        {
            double handle = (cut.Start <= .005 ? cut.End : cut.Start) / Track.Duration * ActualWidth;
            if (Math.Abs(x - handle) <= 9) resize = cut.Start <= .005 ? 2 : 1;
        }
        if (resize == 0 && x > 10 && x < ActualWidth - 10) { InvalidRange?.Invoke(); return; }
        dragStart = x; dragEnd = x; CaptureMouse(); e.Handled = true;
    }
    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (dragStart is null) return;
        dragEnd = Math.Clamp(e.GetPosition(this).X, 0, ActualWidth);
        if (SelectedCut is { } cut && Track is { } track && resize != 0)
        {
            if (resize == 1) cut.Start = Math.Clamp(TimeAt(dragEnd), .01, track.Duration - .5);
            else cut.End = Math.Clamp(TimeAt(dragEnd), .5, track.Duration - .01);
            CutAdjusted?.Invoke(cut);
        }
        InvalidateVisual();
    }
    protected override void OnMouseLeftButtonUp(MouseButtonEventArgs e)
    {
        base.OnMouseLeftButtonUp(e);
        if (dragStart is not double start || Track is null) return;
        int mode = resize;
        dragStart = null; ReleaseMouseCapture();
        if (mode == 0 && Math.Abs(dragEnd - start) > 4)
        {
            bool leading = start <= 10;
            RangeSelected?.Invoke(leading ? 0 : TimeAt(dragEnd), leading ? TimeAt(dragEnd) : Track.Duration);
        }
        resize = 0; InvalidateVisual(); e.Handled = true;
    }
    protected override void OnLostMouseCapture(MouseEventArgs e) { dragStart = null; resize = 0; InvalidateVisual(); base.OnLostMouseCapture(e); }
}
