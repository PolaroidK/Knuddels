using System.Runtime.CompilerServices;
using System.Windows;
using System.Windows.Input;

namespace MyChannelDeploy;

/// <summary>Verbindet die Schaltflächen des gemeinsamen Fensterrahmens aus Theme.xaml mit jedem Fenster.</summary>
internal static class WindowFrame
{
    // Klassenweite Bindung statt XAML-Verweis: Der Rahmen bleibt reine Darstellung, und alle Fenster verhalten sich gleich.
    [ModuleInitializer]
    internal static void Register()
    {
        Bind(SystemCommands.MinimizeWindowCommand, SystemCommands.MinimizeWindow);
        Bind(SystemCommands.MaximizeWindowCommand, SystemCommands.MaximizeWindow);
        Bind(SystemCommands.RestoreWindowCommand, SystemCommands.RestoreWindow);
        Bind(SystemCommands.CloseWindowCommand, SystemCommands.CloseWindow);
    }

    private static void Bind(ICommand command, Action<Window> action) =>
        CommandManager.RegisterClassCommandBinding(typeof(Window), new CommandBinding(command, (sender, _) => action((Window)sender)));
}
