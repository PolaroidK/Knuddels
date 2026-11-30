using MyChannelDeploy.Core;

namespace MyChannelDeploy;

public partial class ActivityHistoryWindow : System.Windows.Window
{
    public ActivityHistoryWindow(string? deployment = null, DateTime? day = null)
    {
        InitializeComponent();
        try
        {
            var entries = day is { } selectedDay
                ? new ActivityLogStore().ReadForDay(selectedDay, deployment, limit: int.MaxValue)
                : new ActivityLogStore().ReadRecent(deployment);
            ActivityGrid.ItemsSource = entries;
            HeadingText.Text = day is { } date ? $"Bereitstellungen vom {date:dd.MM.yyyy}" : "Letzte Bereitstellungen";
            SubheadingText.Text = deployment is null ? "Alle Bereitstellungsprofile" : deployment;
            EntriesGroup.Header = day is { } ? "Vorgänge dieses Tages" : "Letzte Vorgänge";
            StatusText.Text = day is { } ? $"{entries.Count} Vorgang/Vorgänge an diesem Tag" : $"{entries.Count} letzte Vorgänge";
        }
        catch (Exception exception)
        {
            StatusText.Text = $"Aktivitätsverlauf konnte nicht gelesen werden: {exception.Message}";
        }
    }

    private void TitleBarMouseDown(object sender, System.Windows.Input.MouseButtonEventArgs eventArgs)
    {
        if (eventArgs.ClickCount != 2)
        {
            DragMove();
        }
    }

    private void MinimizeClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => WindowState = System.Windows.WindowState.Minimized;

    private void CloseClicked(object sender, System.Windows.RoutedEventArgs eventArgs) => Close();
}
