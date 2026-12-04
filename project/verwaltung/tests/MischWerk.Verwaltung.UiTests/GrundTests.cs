using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Controls;
using MischWerk.Verwaltung.Views;

namespace MischWerk.Verwaltung.UiTests;

/// <summary>
/// Stufe 2: Kernaktion der Verwaltung im echten Hauptfenster: ein Fachrecht über die Rechtekarte vergeben, verbindlich
/// speichern und nach einem Neustart (neues Fenster und neuer Client am selben simulierten Backend) wieder angezeigt finden.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundTests
{
    [Fact(DisplayName = "Ein vergebenes Fachrecht ist nach dem Neustart weiterhin freigegeben")]
    public Task FachrechtBleibtNachNeustart() => WpfHost.Run(async () =>
    {
        using var backend = new Tests.FixtureBackend();
        using (var place = await Arbeitsplatz.OpenAsync(backend))
        {
            await place.SelectAsync(account => account.Uid == "dj-fixture");
            var items = (ItemsControl)place.Permissions.FindName("PermissionItems");
            var choices = items.Items.Cast<PermissionChoice>().ToList();
            var index = choices.FindIndex(choice => choice.Key == "scheduleEdit");
            Assert.False(choices[index].IsGranted, "Das Fachrecht ist vor der Vergabe bereits freigegeben.");
            Oberflaeche.Layout(place.Permissions, new Size(820, 600));
            var presenter = (ContentPresenter)items.ItemContainerGenerator.ContainerFromIndex(index);
            var checkbox = (CheckBox)presenter.ContentTemplate.FindName("PermissionToggle", presenter);
            ((IToggleProvider)new CheckBoxAutomationPeer(checkbox).GetPattern(PatternInterface.Toggle)).Toggle();
            Assert.True(place.Permissions.HasUnsavedChanges, "Die Vergabe wurde nicht als Änderung erkannt.");
            place.Permissions.ConfirmAction = (_, _) => true;
            await Arbeitsplatz.Click(place.Permissions, "SaveButton");
            Assert.True(!place.Permissions.HasUnsavedChanges && backend.Rights["scheduleEdit"], "Die Vergabe wurde nicht gespeichert.");
        }
        // Das Backend überlebt den Neustart; nur Fenster und Client werden ersetzt.
        using var restarted = await Arbeitsplatz.OpenAsync(backend);
        await restarted.SelectAsync(account => account.Uid == "dj-fixture");
        var reloaded = ((ItemsControl)restarted.Permissions.FindName("PermissionItems")).Items.Cast<PermissionChoice>();
        Assert.True(reloaded.Single(choice => choice.Key == "scheduleEdit").IsGranted, "Nach dem Neustart fehlt das gespeicherte Fachrecht.");
    });
}
