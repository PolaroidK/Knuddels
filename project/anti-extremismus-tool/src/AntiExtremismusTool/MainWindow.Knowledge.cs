using System.Windows;
using System.Windows.Controls;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool;

public partial class MainWindow
{
    private void OpenAdd(object sender, RoutedEventArgs e)
    {
        try
        {
            knowledge = store.Load();
            RuleTrigger.Clear(); RuleTitle.Clear(); RuleTerm.Clear(); RuleGuide.Clear(); EditorStatus.Text = "";
            RuleLevel.SelectedIndex = 1; RuleAet.IsChecked = LiteralTrigger.IsChecked = true;
            Workspace.IsEnabled = false; EditorOverlay.Visibility = Visibility.Visible;
            Dispatcher.BeginInvoke(() => RuleTrigger.Focus());
        }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException) { StatusText.Text = error.Message; }
    }
    private void SaveKnowledge(object sender, RoutedEventArgs e)
    {
        if (knowledge is null) return;
        try
        {
            var phrase = RuleTrigger.Text.Trim(); var title = RuleTitle.Text.Trim(); var term = RuleTerm.Text.Trim();
            if (phrase.Length == 0 || title.Length == 0 || term.Length == 0) throw new InvalidDataException("Auslöser, Titel und Fachbegriff sind erforderlich.");
            var rule = new Rule { Source = "Eigenes Wissen", Title = title, Display = "Eigenes Wissen: " + title, Term = term,
                Guide = RuleGuide.Text.Trim(), Level = ((ComboBoxItem)RuleLevel.SelectedItem).Content.ToString()!, AetRelevant = RuleAet.IsChecked == true };
            if (LiteralTrigger.IsChecked == true) rule.Keys = [phrase]; else rule.Patterns = [phrase];
            knowledge = store.Save(knowledge.Rules.Append(rule), knowledge.Version);
            HideOverlays(); ResetResult(); StatusText.Text = "Eigene Regel lokal gespeichert. Sie ist ab der nächsten Prüfung aktiv.";
        }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException or ArgumentException) { EditorStatus.Text = error.Message; }
    }
    private void OpenManager(object sender, RoutedEventArgs e)
    {
        Workspace.IsEnabled = false; ManagerOverlay.Visibility = Visibility.Visible;
        ReloadKnowledge(sender,e);
        Dispatcher.BeginInvoke(() => KnowledgeList.Focus());
    }
    private void ReloadKnowledge(object sender, RoutedEventArgs e)
    {
        RemovalConfirmation.Visibility = Visibility.Collapsed;
        try
        {
            knowledge = store.Load(); KnowledgeList.ItemsSource = knowledge.Rules; KnowledgeList.SelectedItem = null;
            ManagerStatus.Text = knowledge.Rules.Count == 0 ? "Du hast noch keine eigenen Regeln hinterlegt." : "";
            KnowledgeInfo.Text = "Speicherort: " + store.FilePath;
        }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException)
        { knowledge = null; KnowledgeList.ItemsSource = null; ManagerStatus.Text = error.Message; }
        RemoveRuleButton.IsEnabled = false;
    }
    private void KnowledgeSelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (RemoveRuleButton is null) return;
        RemoveRuleButton.IsEnabled = KnowledgeList.SelectedItem is Rule;
        RemovalConfirmation.Visibility = Visibility.Collapsed;
        KnowledgeInfo.Text = KnowledgeList.SelectedItem is Rule rule ? rule.Level + " · " + rule.Term + "\n" + rule.Guide : "Speicherort: " + store.FilePath;
    }
    private void RequestRemoval(object sender, RoutedEventArgs e) { if (KnowledgeList.SelectedItem is Rule) RemovalConfirmation.Visibility = Visibility.Visible; }
    private void KeepRule(object sender, RoutedEventArgs e) => RemovalConfirmation.Visibility = Visibility.Collapsed;
    private void RemoveRule(object sender, RoutedEventArgs e)
    {
        if (knowledge is null || KnowledgeList.SelectedItem is not Rule selected) return;
        try
        {
            _ = store.Save(knowledge.Rules.Where(r => !ReferenceEquals(r, selected)), knowledge.Version);
            ReloadKnowledge(sender,e); ResetResult(); StatusText.Text = "Die eigene Regel wurde entfernt. Der eingebaute Katalog bleibt unverändert.";
        }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException) { ManagerStatus.Text = error.Message; RemovalConfirmation.Visibility = Visibility.Collapsed; }
    }
    private void CloseOverlay(object sender, RoutedEventArgs e) => HideOverlays();
    private void HideOverlays()
    {
        EditorOverlay.Visibility = ManagerOverlay.Visibility = Visibility.Collapsed;
        RemovalConfirmation.Visibility = Visibility.Collapsed; Workspace.IsEnabled = true; knowledge = null; Input.Focus();
    }
}
