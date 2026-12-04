using System.Collections;
using System.Reflection;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    private sealed class MemoryAutostart : IAutostartRegistration
    {
        public bool Configured { get; set; }
        public bool Enabled { get; set; }
    }

    private static void StartupAudit()
    {
        var name = "MischWerk.Vorschau." + Guid.NewGuid().ToString("N");
        using var shown = new ManualResetEventSlim();
        using var first = new SingleInstanceService(name);
        Check(first.TryStart(shown.Set), "Erster Programmstart übernimmt die isolierte Einzelinstanz");
        var secondStarted = Task.Run(() =>
        {
            using var second = new SingleInstanceService(name);
            return second.TryStart(() => { });
        }).GetAwaiter().GetResult();
        Check(!secondStarted && shown.Wait(TimeSpan.FromSeconds(3)), "Mehrfachstart erzeugt keine zweite Instanz und signalisiert das Öffnen des vorhandenen Fensters");
    }

    private static object MenuItem(TrayService tray, string text)
    {
        var menu = Field(tray, "_menu")!;
        var items = (IEnumerable)menu.GetType().GetProperty("Items")!.GetValue(menu)!;
        return items.Cast<object>().Single(item => (string?)item.GetType().GetProperty("Text")!.GetValue(item) == text);
    }

    private static void PerformMenuClick(object item) => item.GetType().GetMethod("PerformClick", BindingFlags.Public | BindingFlags.Instance)!.Invoke(item, null);

    private static void TrayMenuAudit()
    {
        var registration = new MemoryAutostart();
        var opened = false; var exited = false;
        using (var tray = new TrayService(() => opened = true, () => exited = true, true, registration))
        {
            Check(registration.Configured && registration.Enabled, "Autostart wird bei der ersten Anmeldung standardmäßig eingeschaltet, hier mit isolierter Registrierung");
            PerformMenuClick(MenuItem(tray, "Mit Windows starten"));
            Check(!registration.Enabled, "Tray-Menü schaltet Autostart aus");
            PerformMenuClick(MenuItem(tray, "Mit Windows starten"));
            Check(registration.Enabled, "Tray-Menü schaltet Autostart wieder ein");
            PerformMenuClick(MenuItem(tray, "Öffnen"));
            PerformMenuClick(MenuItem(tray, "Beenden"));
            Check(opened && exited, "Tray-Menü führt Öffnen und Beenden tatsächlich aus");
            PerformMenuClick(MenuItem(tray, "Mit Windows starten"));
        }
        using (var reopened = new TrayService(() => { }, () => { }, true, registration))
            Check(!registration.Enabled, "Ein ausdrücklich abgeschalteter Autostart bleibt beim nächsten Start abgeschaltet");
    }
}
