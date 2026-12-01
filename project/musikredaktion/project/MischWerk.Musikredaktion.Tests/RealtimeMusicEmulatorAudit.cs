using System.Collections.Concurrent;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task EmulatorCatalogFeedAuditAsync(int port)
    {
        if(port is <1024 or >65535)throw new ArgumentException("Ungültiger lokaler Emulatorport.");
        const string project="demo-musikredaktion-metadata";
        var endpoint=new Uri($"http://127.0.0.1:{port}");
        var options=new FirebaseOptions("emulator-only",project,"(default)");
        string Jwt(string uid)
        {
            string Part(object value)=>Convert.ToBase64String(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(value))).TrimEnd('=').Replace('+','-').Replace('/','_');
            long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            return Part(new{alg="none",typ="JWT"})+"."+Part(new{sub=uid,user_id=uid,aud=project,iss="https://securetoken.google.com/"+project,iat=now,exp=now+3600,firebase=new{sign_in_provider="custom"}})+".";
        }
        string member=Jwt("mitglied"),id="grpc-"+Guid.NewGuid().ToString("N");
        string url=$"{endpoint}v1/projects/{project}/databases/(default)/documents/musikredaktion_catalog/{id}";
        using var http=new HttpClient();http.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer","owner");
        async Task Change(string title)
        {
            using var response=await http.PatchAsJsonAsync(url,new{fields=new{title=new{stringValue=title}}});
            if(!response.IsSuccessStatusCode)throw new InvalidOperationException("Synthetischer Katalogeintrag konnte nicht geschrieben werden.");
        }
        var changes=new ConcurrentQueue<MusicCatalogChange>();
        var ready=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var renewed=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var stop=new CancellationTokenSource(TimeSpan.FromSeconds(20));
        int calls=0, successfulTokens=0;
        var listener=new FirestoreCatalogListener(options,(force,_)=>
        {
            int call=Interlocked.Increment(ref calls);
            if(call==1)throw new TaskCanceledException("Synthetische Zeitüberschreitung der Token-Verbindung.");
            int available=Interlocked.Increment(ref successfulTokens);
            if(call>1&&force)renewed.TrySetResult();
            return Task.FromResult((member,DateTimeOffset.UtcNow.AddSeconds(available==1?61:3600)));
        },endpoint);
        var running=listener.RunAsync(changes.Enqueue,state=>{if(state==MusicFeedState.Connected)ready.TrySetResult();},stop.Token);
        try
        {
            await ready.Task.WaitAsync(stop.Token);
            Check(calls>=2,"Auch nach einer Zeitüberschreitung der Anmeldung wird die Änderungsverbindung automatisch wieder aufgebaut");
            await Change("Erste echte Änderung");
            while(!changes.Any(change=>change.DocumentId==id))await Task.Delay(20,stop.Token);
            long version=changes.Where(change=>change.DocumentId==id).Max(change=>change.Version);
            Check(version>0,"Ein echtes Firestore-Schreibereignis erreicht den gRPC-Listener mit Firebase-Nutzertoken und aktiven Regeln");
            await renewed.Task.WaitAsync(stop.Token);
            await Change("Nach Tokenerneuerung");
            while(!changes.Any(change=>change.DocumentId==id&&change.Version>version))await Task.Delay(20,stop.Token);
            Check(calls>=2,"Die Token-Erneuerung nimmt denselben Änderungsstream wieder auf und verliert keine folgende Änderung");
            var accessChanges = new ConcurrentQueue<MusicCatalogChange>();
            var accessReady = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var accessListener = new FirestoreCatalogListener(options, (_, _) => Task.FromResult((member, DateTimeOffset.UtcNow.AddHours(1))),
                endpoint, "accountPermissions/mitglied");
            using var accessStop = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var accessRunning = accessListener.RunAsync(accessChanges.Enqueue, state => { if (state == MusicFeedState.Connected) accessReady.TrySetResult(); }, accessStop.Token);
            try
            {
                await accessReady.Task.WaitAsync(accessStop.Token);
                long accessVersion = accessChanges.Max(change => change.Version);
                string accessUrl = $"{endpoint}v1/projects/{project}/databases/(default)/documents/accountPermissions/mitglied";
                using var accessResponse = await http.PatchAsJsonAsync(accessUrl, new { fields = new
                {
                    version = new { integerValue = "1" }, revision = new { integerValue = "2" }, enabled = new { booleanValue = true },
                    ownerProtected = new { booleanValue = false }, permissions = new { mapValue = new { fields = new
                    { musicPublish = new { booleanValue = false }, musicMetadataEdit = new { booleanValue = true }, musicAudioEdit = new { booleanValue = false } } } }
                } });
                accessResponse.EnsureSuccessStatusCode();
                while (!accessChanges.Any(change => change.DocumentId == "mitglied" && change.Version > accessVersion)) await Task.Delay(20, accessStop.Token);
                Check(true, "Die eigene Rechteänderung erreicht den dokumentbezogenen echten Stream ohne periodischen Katalogscan");
            }
            finally { await accessStop.CancelAsync(); await accessRunning; }
            using var deniedStop=new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var denied=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            int forbiddenChanges=0;
            var outsider=new FirestoreCatalogListener(options,(_,_)=>Task.FromResult((Jwt("ohne-rechte"),DateTimeOffset.UtcNow.AddHours(1))),endpoint);
            var blocked=outsider.RunAsync(_=>Interlocked.Increment(ref forbiddenChanges),state=>
            {if(state==MusicFeedState.AccessDenied)denied.TrySetResult();},deniedStop.Token);
            try{await denied.Task.WaitAsync(deniedStop.Token);Check(forbiddenChanges==0,"Ein gewöhnliches Konto ohne Musikfreigabe erhält auch über den echten Änderungsstream keine Katalogdaten");}
            finally{await deniedStop.CancelAsync();await blocked;}
        }
        finally
        {
            await stop.CancelAsync();await running;
            using var response=await http.DeleteAsync(url);
            if(!response.IsSuccessStatusCode)throw new InvalidOperationException("Der synthetische Emulator-Eintrag konnte nicht entfernt werden.");
        }
    }
}
