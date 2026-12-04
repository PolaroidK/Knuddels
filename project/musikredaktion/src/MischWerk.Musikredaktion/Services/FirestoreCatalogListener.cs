using Google.Cloud.Firestore.V1;
using Google.Protobuf;
using Grpc.Core;
using Grpc.Net.Client;
using System.IO;
using System.Net.Http;

namespace MischWerk.Musikredaktion.Services;

internal enum MusicFeedState { Connecting, Connected, Reconnecting, AccessDenied }
internal sealed record MusicCatalogChange(string DocumentId, long Version, bool Deleted = false, bool Reset = false);
internal interface IMusicCatalogListener
{
    Task RunAsync(Action<MusicCatalogChange> changed, Action<MusicFeedState> state, CancellationToken cancellationToken);
}

// Der Stream benutzt ausschließlich das vorhandene Firebase-Nutzertoken; keine Dienstkonto-Anmeldung.
internal sealed class FirestoreCatalogListener(
    FirebaseOptions options, Func<bool, CancellationToken, Task<(string Token, DateTimeOffset ExpiresAt)>> token,
    Uri? endpoint = null, string? documentPath = null, Func<DateTimeOffset?>? since = null) : IMusicCatalogListener
{
    public async Task RunAsync(Action<MusicCatalogChange> changed, Action<MusicFeedState> state, CancellationToken cancellationToken)
    {
        using var channel = GrpcChannel.ForAddress(endpoint ?? new Uri("https://firestore.googleapis.com"));
        var client = new Firestore.FirestoreClient(channel);
        string database = $"projects/{options.ProjectId}/databases/{options.DatabaseId}";
        var present = new HashSet<string>(StringComparer.Ordinal);
        ByteString resume = ByteString.Empty;
        int failures = 0;
        bool refreshToken = false;
        MusicFeedState? lastState = null;
        void Report(MusicFeedState value) { if (lastState != value) { lastState = value; state(value); } }
        Report(MusicFeedState.Connecting);
        while (!cancellationToken.IsCancellationRequested)
        {
            using var renewal = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            try
            {
                var identity = await token(refreshToken, cancellationToken);
                refreshToken = false;
                // Eine normale Tokenerneuerung setzt den Abgleich nicht zurück.
                var remaining = identity.ExpiresAt - DateTimeOffset.UtcNow - TimeSpan.FromMinutes(1);
                renewal.CancelAfter(remaining > TimeSpan.Zero ? remaining : TimeSpan.FromSeconds(1));
                var headers = new Metadata { { "authorization", "Bearer " + identity.Token },
                    { "x-goog-request-params", "database=" + Uri.EscapeDataString(database) } };
                using var call = client.Listen(headers, cancellationToken: renewal.Token);
                var query = new StructuredQuery { From = { new StructuredQuery.Types.CollectionSelector { CollectionId = "musikredaktion_catalog" } } };
                // Mit bestätigtem lokalem Katalog nur Dokumente ab dessen Änderungsstand beobachten:
                // syncSharedMusic setzt updatedAt bei jeder Änderung einschließlich Löschvermerken.
                if (resume.Length == 0 && since?.Invoke() is { } start)
                    query.Where = new StructuredQuery.Types.Filter { FieldFilter = new StructuredQuery.Types.FieldFilter
                    {
                        Field = new StructuredQuery.Types.FieldReference { FieldPath = "updatedAt" },
                        Op = StructuredQuery.Types.FieldFilter.Types.Operator.GreaterThanOrEqual,
                        Value = new Value { TimestampValue = Google.Protobuf.WellKnownTypes.Timestamp.FromDateTimeOffset(start) }
                    } };
                var target = new Target { TargetId = 1, Query = new Target.Types.QueryTarget { Parent = database + "/documents", StructuredQuery = query } };
                if (documentPath is not null)
                    target = new Target { TargetId = 1, Documents = new Target.Types.DocumentsTarget { Documents = { database + "/documents/" + documentPath } } };
                if (resume.Length > 0) target.ResumeToken = resume;
                else present.Clear();
                await call.RequestStream.WriteAsync(new ListenRequest { Database = database, AddTarget = target }, renewal.Token);
                while (await call.ResponseStream.MoveNext(renewal.Token))
                {
                    var response = call.ResponseStream.Current;
                    switch (response.ResponseTypeCase)
                    {
                        case ListenResponse.ResponseTypeOneofCase.DocumentChange:
                            var document = response.DocumentChange.Document;
                            string id = document.Name[(document.Name.LastIndexOf('/') + 1)..];
                            present.Add(document.Name);
                            changed(new(id, document.UpdateTime?.ToDateTime().Ticks ?? 0));
                            break;
                        case ListenResponse.ResponseTypeOneofCase.DocumentDelete:
                            present.Remove(response.DocumentDelete.Document);
                            changed(new(response.DocumentDelete.Document.Split('/')[^1], 0, Deleted: true));
                            break;
                        case ListenResponse.ResponseTypeOneofCase.DocumentRemove:
                            present.Remove(response.DocumentRemove.Document);
                            changed(new(response.DocumentRemove.Document.Split('/')[^1], 0, Deleted: true));
                            break;
                        case ListenResponse.ResponseTypeOneofCase.TargetChange:
                            var update = response.TargetChange;
                            if (update.Cause?.Code > 0)
                                throw new RpcException(new Status((StatusCode)update.Cause.Code, "Die Änderungsverbindung wurde abgewiesen."));
                            if (update.TargetChangeType == TargetChange.Types.TargetChangeType.Remove)
                                throw new IOException("Die Änderungsverbindung wird wieder aufgenommen.");
                            if (update.TargetChangeType == TargetChange.Types.TargetChangeType.Reset)
                            {
                                resume = ByteString.Empty; present.Clear(); changed(new("", 0, Reset: true));
                            }
                            if (update.ResumeToken.Length > 0) resume = update.ResumeToken;
                            if (update.TargetChangeType == TargetChange.Types.TargetChangeType.Current)
                            { failures = 0; Report(MusicFeedState.Connected); }
                            break;
                        case ListenResponse.ResponseTypeOneofCase.Filter:
                            if (response.Filter.Count != present.Count)
                            {
                                // Ein unvollständiger Wiederaufnahmestand wird neu aufgebaut, niemals still übergangen.
                                resume = ByteString.Empty; changed(new("", 0, Reset: true));
                                throw new IOException("Der Änderungsstand wird erneut verbunden.");
                            }
                            break;
                    }
                }
                Report(MusicFeedState.Reconnecting);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { break; }
            catch (RpcException) when (cancellationToken.IsCancellationRequested) { break; }
            catch (OperationCanceledException) when (renewal.IsCancellationRequested) { refreshToken = true; continue; }
            catch (RpcException) when (renewal.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
            { refreshToken = true; continue; }
            catch (RpcException error)
            {
                refreshToken = error.StatusCode == StatusCode.Unauthenticated;
                Report(error.StatusCode == StatusCode.PermissionDenied ? MusicFeedState.AccessDenied : MusicFeedState.Reconnecting);
            }
            catch (Exception error) when (error is HttpRequestException or IOException or InvalidOperationException or OperationCanceledException)
            { Report(MusicFeedState.Reconnecting); }
            try { await Task.Delay(TimeSpan.FromSeconds(Math.Min(60, Math.Pow(2, Math.Min(++failures, 6)))), cancellationToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
