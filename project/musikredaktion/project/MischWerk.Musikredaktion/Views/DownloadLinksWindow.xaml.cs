using System.Windows;

namespace MischWerk.Musikredaktion.Views;

public partial class DownloadLinksWindow : Window
{
    public string Links { get; private set; } = "";
    public DownloadLinksWindow(string initial = "")
    {
        InitializeComponent();
        MaxWidth = Math.Max(1, SystemParameters.WorkArea.Width - 32);
        MaxHeight = Math.Max(1, SystemParameters.WorkArea.Height - 32);
        MinWidth = Math.Min(MinWidth, MaxWidth); MinHeight = Math.Min(MinHeight, MaxHeight);
        LinksInput.Text = initial;
        Loaded += (_, _) => { LinksInput.Focus(); LinksInput.CaretIndex = LinksInput.Text.Length; };
    }
    void Accept_Click(object sender, RoutedEventArgs e)
    {
        var links = LinksInput.Text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct(StringComparer.Ordinal).ToArray();
        if (links.Length == 0) { ValidationText.Text = "Bitte mindestens einen Link einfügen."; return; }
        if (links.Length > 100) { ValidationText.Text = "Bitte höchstens 100 Links auf einmal übernehmen."; return; }
        Links = string.Join(Environment.NewLine, links);
        DialogResult = true;
    }
    void Cancel_Click(object sender, RoutedEventArgs e) => Close();
    void LinksInput_TextChanged(object sender, System.Windows.Controls.TextChangedEventArgs e)
    { if (ValidationText is not null) ValidationText.Text = ""; }
}
