using System.Threading.Channels;

namespace Aufbereitung;

// Jeder Scheduler besitzt eine eigene begrenzte Warteschlange. Langsame Quellen
// belegen damit keine Ausführungsplätze einer anderen Quelle.
internal sealed class ProviderQueue
{
    readonly Channel<Func<Task>> queue = Channel.CreateBounded<Func<Task>>(new BoundedChannelOptions(256)
        { FullMode = BoundedChannelFullMode.Wait, SingleWriter = false, SingleReader = false });
    internal ProviderQueue(int workers)
    {
        for (int i = 0; i < workers; i++) _ = Task.Run(async () =>
        {
            await foreach (var execute in queue.Reader.ReadAllAsync()) await execute();
        });
    }
    internal async Task<T> Run<T>(Func<Task<T>> action, CancellationToken token)
    {
        var result = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        var context = ExecutionContext.Capture();
        await queue.Writer.WriteAsync(async () =>
        {
            try
            {
                token.ThrowIfCancellationRequested();
                Task<T>? task = null;
                if (context == null) task = action();
                else ExecutionContext.Run(context, _ => task = action(), null);
                result.TrySetResult(await task!);
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { result.TrySetCanceled(token); }
            catch (Exception ex) { result.TrySetException(ex); }
        }, token);
        // Die Arbeit läuft bis zum sicheren Abbruch; kein verwaister Folgeabruf.
        return await result.Task;
    }
}
