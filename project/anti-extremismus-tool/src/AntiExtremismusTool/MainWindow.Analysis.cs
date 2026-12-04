using System.Windows;
using System.Windows.Controls;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool;

public partial class MainWindow
{
    private void InputChanged(object sender, TextChangedEventArgs e)
    {
        if (DecisionLabel is null) return;
        ResetResult();
    }
    private void ResetResult()
    {
        DecisionLabel.Text = "BEREIT"; DecisionLabel.Foreground = Brush("Accent");
        DecisionText.Text = "Einordnung prüfen, um die Hinweise zu sehen.";
        TermsText.Text = "—";
        Details.Document = Document("Der Katalog liefert Hinweise. Vollständigen Kontext und eigene Moderationsvorgaben immer selbst prüfen.");
    }
    private void ClearInput(object sender, RoutedEventArgs e) { Input.Clear(); ResetResult(); StatusText.Text = "Chattext und Ergebnis aus dem Arbeitsspeicher geleert."; Input.Focus(); }
    private async void Analyze(object sender, RoutedEventArgs e)
    {
        if (busy) return;
        SetBusy(true); ResetResult();
        try
        {
            StatusText.Text = "Lokale Einordnung läuft …";
            var text = Input.Text;
            var snapshot = store.Load();
            var result = await Task.Run(() => engine.Analyze(text, snapshot.Rules, shutdown.Token), shutdown.Token);
            if (disposed) return;
            DecisionLabel.Text = result.Level == DecisionLevel.Clear ? "JA" : result.Level == DecisionLevel.Boundary ? "NEIN" : "PRÜFEN";
            DecisionLabel.Foreground = Brush(result.Level == DecisionLevel.Clear ? "ClearState" : result.Level == DecisionLevel.Boundary ? "BoundaryState" : "ContextState");
            DecisionText.Text = result.Decision; TermsText.Text = result.Terms;
            Details.Document = Render(result);
            StatusText.Text = result.Status + (!store.Migrated ? "" : store.LegacyRemoved
                ? " Vorhandenes eigenes Wissen wurde an den neuen Speicherort übernommen und am bisherigen Ort entfernt."
                : " Vorhandenes eigenes Wissen wurde an den neuen Speicherort übernommen; die Originaldatei konnte nicht entfernt werden und bleibt erhalten.");
        }
        catch (OperationCanceledException) { if (!disposed) StatusText.Text = "Prüfung beendet."; }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException or InvalidOperationException or ArgumentException)
        { if (!disposed) { ResetResult(); StatusText.Text = error.Message; } }
        finally { if (!disposed) SetBusy(false); }
    }
    private void SetBusy(bool value)
    {
        busy = value;
        Input.IsEnabled = AnalyzeButton.IsEnabled = ClearButton.IsEnabled = AddButton.IsEnabled = ManageButton.IsEnabled = !value;
        Progress.Visibility = value ? Visibility.Visible : Visibility.Collapsed;
    }
}
