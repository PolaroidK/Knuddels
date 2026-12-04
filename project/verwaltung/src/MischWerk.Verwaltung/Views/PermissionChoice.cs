using System.ComponentModel;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Views;

/// <summary>Bedienzustand eines Rechtekästchens in der Rechteansicht.</summary>
public sealed class PermissionChoice(PermissionDefinition definition) : INotifyPropertyChanged
{
    public string Key => definition.Key;
    /// <summary>Sichtbarer Name ausschließlich aus dem bestätigten Serverkatalog.</summary>
    public string Label => definition.Label;
    public string Description => definition.Description;
    bool _isGranted;
    public bool IsGranted
    {
        get => _isGranted;
        set { if (_isGranted == value) return; _isGranted = value; PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(IsGranted))); }
    }
    public event PropertyChangedEventHandler? PropertyChanged;
}
