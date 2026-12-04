namespace MischWerk.Verwaltung.Core.Services;

/// <summary>Steuert die sitzungsgebundenen Lesestände einer Anmeldung, ohne Schreibfreigaben zu erteilen.</summary>
public interface ISessionReads
{
    /// <summary>Verwirft alle zwischengespeicherten Lesestände, etwa für ausdrückliches Neuladen.</summary>
    void InvalidateReads();
    /// <summary>Lädt den ersten Verlauf sowie DJ-Zugang und Nick parallel vor; schreibt keine Daten.</summary>
    Task PreloadAsync(CancellationToken ct = default);
}
