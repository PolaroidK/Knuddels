namespace MischWerk.Musikredaktion.Services;

// Fachlich bekannte Ablehnung eines gemeinsamen Schreibvorgangs; die Meldung
// enthält keine fremden Rohantworten.
internal sealed class FirebaseWriteException(string message, bool isPreconditionFailure, string code = "", bool permanent = false) : Exception(message)
{
    public bool IsPreconditionFailure { get; } = isPreconditionFailure;
    public string Code { get; } = code;
    public bool IsPermanentFailure { get; } = permanent;
}
