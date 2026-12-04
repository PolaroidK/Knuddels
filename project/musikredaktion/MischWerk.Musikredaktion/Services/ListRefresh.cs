using System.Collections.ObjectModel;

namespace MischWerk.Musikredaktion.Services;

// Nur tatsächlich geänderte Zeilen melden. Laufende Hintergrundarbeit darf
// weder Auswahl noch Scrollposition durch ein vollständiges Reset verlieren.
internal static class ListRefresh
{
    internal static void Update<T>(ObservableCollection<T> target, IReadOnlyList<T> source) where T : class
        => Update<T, T>(target, source, item => item, ReferenceEqualityComparer.Instance);

    internal static void Update<T, TKey>(ObservableCollection<T> target, IReadOnlyList<T> source, Func<T, TKey> key,
        IEqualityComparer<TKey>? comparer = null) where TKey : notnull
    {
        comparer ??= EqualityComparer<TKey>.Default;
        var wanted = source.Select(key).ToHashSet(comparer);
        for (int index = target.Count - 1; index >= 0; index--)
            if (!wanted.Contains(key(target[index]))) target.RemoveAt(index);
        for (int index = 0; index < source.Count; index++)
        {
            if (index < target.Count && comparer.Equals(key(target[index]), key(source[index])))
            { if (!EqualityComparer<T>.Default.Equals(target[index], source[index])) target[index] = source[index]; continue; }
            int existing = -1;
            for (int next = index + 1; next < target.Count; next++)
                if (comparer.Equals(key(target[next]), key(source[index]))) { existing = next; break; }
            if (existing >= 0) { target.Move(existing, index); if (!EqualityComparer<T>.Default.Equals(target[index], source[index])) target[index] = source[index]; }
            else target.Insert(index, source[index]);
        }
    }
}
