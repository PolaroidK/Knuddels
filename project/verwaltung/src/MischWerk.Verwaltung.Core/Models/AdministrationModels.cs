namespace MischWerk.Verwaltung.Core.Models;

public sealed record FirebaseSession(string UserId, string IdToken, string RefreshToken, DateTimeOffset ExpiresAt, string Email);
public sealed record CreatedAccount(string Uid, string Email);
public sealed record DjServerAccess(string Host, int Port, string Mountpoint, string ModeratorId, string Username, string Password, bool Tls, bool IsPublic);
