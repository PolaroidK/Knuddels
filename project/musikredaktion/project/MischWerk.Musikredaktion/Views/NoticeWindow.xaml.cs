using System.Windows;

namespace MischWerk.Musikredaktion.Views;

public partial class NoticeWindow : Window
{
    public NoticeWindow(string title, string message)
    {
        InitializeComponent();
        MaxWidth = Math.Max(1, SystemParameters.WorkArea.Width - 32);
        MaxHeight = Math.Max(1, SystemParameters.WorkArea.Height - 32);
        Title = title;
        DialogTitle.Text = title;
        MessageText.Text = message;
    }

    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
