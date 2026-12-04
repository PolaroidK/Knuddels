using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Controls;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Views;

namespace MischWerk.Verwaltung.Tests;

static partial class Program
{
    static async Task CheckOwnerPermissionsAsync(PermissionsView view, FixtureBackend backend, ComboBox selector,
        PermissionAccount[] accounts, PermissionChoice[] choices)
    {
        var items = (ItemsControl)view.FindName("PermissionItems");
        var enabled = (CheckBox)view.FindName("EnabledInput");
        var save = (Button)view.FindName("SaveButton");
        var name = (TextBox)view.FindName("AccountNameInput");
        var owner = accounts.Single(account => account.IsOwner);
        selector.SelectedItem = owner;
        await Task.Delay(10);
        Check(items.Visibility == Visibility.Visible && items.Items.Count == choices.Length && !items.IsEnabled,
            "Die Inhaberfreigaben sind nicht sichtbar oder bearbeitbar.");
        Check(choices.All(choice => choice.IsGranted == owner.Permissions[choice.Key]) && choices.All(choice => choice.IsGranted),
            "Die angezeigten Inhaberfreigaben weichen von der bestätigten Serverantwort ab.");
        Check(enabled.Visibility == Visibility.Visible && !enabled.IsEnabled && enabled.IsChecked == owner.Enabled,
            "Der feste Arbeitszugang des Inhabers ist ausgeblendet, veränderbar oder falsch angezeigt.");
        Check(choices.Single(choice => choice.Key == "musicMetadataEdit").Label.Contains("Ramp", StringComparison.Ordinal),
            "Ramp fehlt im sichtbaren Namen der Musikdatenfreigabe.");
        Check(!view.HasUnsavedChanges && !save.IsEnabled, "Die Auswahl des Inhabers erzeugt ungespeicherte Änderungen.");

        view.Measure(new Size(820, 600)); view.Arrange(new Rect(0, 0, 820, 600)); view.UpdateLayout();
        var presenter = (ContentPresenter)items.ItemContainerGenerator.ContainerFromIndex(0);
        // Die tatsächlich erzeugte Karte prüfen, einschließlich Tastatur-/Automatisierungsschutz.
        var checkbox = (CheckBox)presenter.ContentTemplate.FindName("PermissionToggle", presenter);
        var toggle = (IToggleProvider)new CheckBoxAutomationPeer(checkbox).GetPattern(PatternInterface.Toggle);
        await Reject<System.Windows.Automation.ElementNotEnabledException>(() => { toggle.Toggle(); return Task.CompletedTask; });
        Check(!view.HasUnsavedChanges && choices.All(choice => choice.IsGranted), "Eine gesperrte Inhaberkarte wurde verändert.");
        view.DiscardChanges();
        Check(choices.All(choice => choice.IsGranted) && !view.HasUnsavedChanges, "Verwerfen verliert die Inhaberanzeige.");

        string? confirmation = null;
        view.ConfirmAction = (message, _) => { confirmation = message; return true; };
        var rightsBefore = backend.Rights.ToDictionary(pair => pair.Key, pair => pair.Value);
        var writesBefore = backend.Writes;
        name.Text = "Inhaber Nord";
        save.RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
        Check(backend.Writes == writesBefore + 1 && backend.LastWrite!.Value.GetProperty("operation").GetString() == "setName"
            && !backend.LastWrite.Value.TryGetProperty("permissions", out _) && backend.Rights.All(pair => rightsBefore[pair.Key] == pair.Value),
            "Das Speichern des Inhabernamens schreibt oder verändert Freigaben.");
        Check(confirmation is not null && !confirmation.Contains("Freigeben:") && !confirmation.Contains("Entziehen:")
            && !view.HasUnsavedChanges && items.Visibility == Visibility.Visible && !items.IsEnabled,
            "Das Speichern des Inhabernamens behandelt feste Freigaben als Änderung oder verliert die Ansicht.");

        selector.SelectedItem = ((IEnumerable<PermissionAccount>)selector.ItemsSource).Single(account => account.Uid == "dj-fixture");
        await Task.Delay(10);
        Check(items.IsEnabled && enabled.IsEnabled && choices.All(choice => choice.IsGranted == backend.Rights[choice.Key]),
            "Nach dem Inhaberwechsel bleiben fremde Freigaben gesperrt oder übernehmen Inhaberrechte.");
    }
}
