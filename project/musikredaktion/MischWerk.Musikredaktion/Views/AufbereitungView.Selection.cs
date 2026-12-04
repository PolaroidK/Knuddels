using System.Windows;
using System.Windows.Controls;
using Aufbereitung;

namespace MischWerk.Musikredaktion.Views;

public partial class AufbereitungView
{
    PreparationReviewGroup reviewGroup;
    bool changingReviewGroup;
    PreparationReviewGroup SelectedReviewGroup => reviewGroup;
    Track[] FilteredTracks() => workspace?.WorkTracks.Where(track => PreparationReviewGroups.Matches(track, SelectedReviewGroup)).ToArray() ?? [];

    void PreparationFilter_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (changingReviewGroup) return;
        if (workspace is not null && (IsBusy || !CommitTagEdits()))
        {
            changingReviewGroup = true;
            try { PreparationFilter.SelectedValue = reviewGroup; }
            finally { changingReviewGroup = false; }
            return;
        }
        reviewGroup = PreparationFilter.SelectedValue is PreparationReviewGroup group ? group : PreparationReviewGroup.All;
        if (workspace is null) return;
        // Ein Gruppenwechsel nimmt keine unsichtbar markierten Titel in die nächste Bestätigung mit.
        foreach (var track in workspace.Tracks) track.ConfirmationSelected = false;
        RefreshPages();
    }

    void SelectAllPreparation_Click(object sender, RoutedEventArgs e)
    {
        if (workspace is null || IsBusy || !CommitTagEdits()) return;
        var visible = FilteredTracks();
        bool select = visible.Any(track => !track.ConfirmationSelected);
        foreach (var track in visible) track.ConfirmationSelected = select;
        RefreshSelectionControls();
    }

    void PreparationSelection_Click(object sender, RoutedEventArgs e) => RefreshSelectionControls();

    void RefreshSelectionControls()
    {
        if (SelectAllPreparationCheckBox is null || ConfirmMetadataButton is null || workspace is null) return;
        var visible = FilteredTracks();
        int marked = visible.Count(track => track.ConfirmationSelected);
        SelectAllPreparationCheckBox.IsChecked = marked == 0 ? false : marked == visible.Length ? true : null;
        SelectAllPreparationCheckBox.IsEnabled = !IsBusy && visible.Length > 0;
        PreparationFilter.IsEnabled = !IsBusy;
        PreparationSelectionText.Text = marked == 0 ? "" : $"{marked} ausgewählt";
        ConfirmMetadataButton.Content = marked == 0 ? "Angaben bestätigen" : $"{marked} Titel bestätigen";
        ConfirmMetadataButton.IsEnabled = !IsBusy && (marked > 0 || TracksGrid.SelectedItem is Track);
    }
}
