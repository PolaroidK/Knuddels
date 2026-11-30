using System.ComponentModel;
using System.Windows;
using System.Windows.Threading;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

public partial class MainWindow
{
    private void AddSnippet_Click(object sender, RoutedEventArgs e)
    {
        var snippet = new Snippet("Neuer Baustein", HotkeyNotation.Alt, 'Q', "Text", false, SendMethod.Type);
        var editor = new SnippetEditorWindow(snippet) { Owner = this };
        if (editor.ShowDialog() != true || editor.Result is null)
        {
            return;
        }
        if (!_catalog.TryAdd(editor.Result, out var error))
        {
            SetStatus(error);
            return;
        }
        RefreshSnippetRows(editor.Result);
        SetStatus("Neuer Textbaustein – zum Aktivieren speichern.");
    }

    private void EditSnippet_Click(object sender, RoutedEventArgs e) => EditSelectedSnippet();

    private void SnippetGrid_MouseDoubleClick(object sender, System.Windows.Input.MouseButtonEventArgs e) =>
        EditSelectedSnippet();

    private void DeleteSnippet_Click(object sender, RoutedEventArgs e)
    {
        if (SnippetGrid.SelectedItem is not SnippetRow row)
        {
            SetStatus("Bitte zuerst einen Textbaustein auswählen.");
            return;
        }
        if (row.Snippet.FixedId is not null)
        {
            SetStatus("Feste Textbausteine können nicht gelöscht werden.");
            return;
        }
        if (System.Windows.MessageBox.Show(this, $"„{row.Label}“ wirklich löschen?", "Textbaustein löschen",
                MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes)
        {
            return;
        }
        if (!_catalog.TryRemove(row.Snippet, out var error))
        {
            SetStatus(error);
            return;
        }
        RefreshSnippetRows();
        SetStatus("Textbaustein gelöscht – zum Aktivieren speichern.");
    }

    private void EditSelectedSnippet()
    {
        if (SnippetGrid.SelectedItem is not SnippetRow row)
        {
            SetStatus("Bitte zuerst einen Textbaustein auswählen.");
            return;
        }
        var editor = new SnippetEditorWindow(row.Snippet) { Owner = this };
        if (editor.ShowDialog() != true || editor.Result is null)
        {
            return;
        }
        if (!_catalog.TryUpdate(row.Snippet, editor.Result, out var error))
        {
            SetStatus(error);
            return;
        }
        RefreshSnippetRows(editor.Result);
        SetStatus("Textbaustein geändert – zum Aktivieren speichern.");
    }

    private void RefreshSnippetRows(Snippet? select = null)
    {
        var rows = _catalog.Items.Select(snippet => new SnippetRow(snippet)).ToArray();
        SnippetGrid.ItemsSource = rows;
        QuickkeyOverview.ItemsSource = rows;
        if (select is not null)
        {
            SnippetGrid.SelectedItem = rows.FirstOrDefault(row => row.Snippet == select);
        }
    }

}
