using System.Globalization;

namespace MischWerk.Musikredaktion.Services;

internal static class RampTime
{
    internal static string Format(long milliseconds) => string.Create(CultureInfo.InvariantCulture,
        $"{milliseconds / 60000:00}:{milliseconds / 1000 % 60:00}.{milliseconds % 1000:000}");

    internal static long? Parse(string text)
    {
        var parts = text.Trim().Replace(',', '.').Split(':');
        if (parts.Length != 2 || !long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out long minutes)
            || !decimal.TryParse(parts[1], NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out decimal seconds)
            || seconds < 0 || seconds >= 60 || minutes > 10080 || seconds * 1000 != decimal.Truncate(seconds * 1000)) return null;
        return checked(minutes * 60000 + (long)(seconds * 1000));
    }
}
