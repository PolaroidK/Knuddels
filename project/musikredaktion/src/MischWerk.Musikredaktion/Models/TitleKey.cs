using System.Globalization;
using System.Text;

namespace MischWerk.Musikredaktion.Models;

public static class TitleKey
{
    public static string Normalize(string value)
    {
        var normalized = (value ?? "").Normalize(NormalizationForm.FormKC).Trim();
        var builder = new StringBuilder(normalized.Length);
        var pendingSpace = false;

        foreach (var character in normalized)
        {
            if (char.IsWhiteSpace(character))
            {
                pendingSpace = builder.Length > 0;
                continue;
            }

            if (pendingSpace) builder.Append(' ');
            builder.Append(char.ToUpper(character, CultureInfo.GetCultureInfo("de-DE")));
            pendingSpace = false;
        }

        return builder.ToString();
    }

    public static string Create(string title, string artist) => $"{Normalize(title)}\0{Normalize(artist)}";
}
