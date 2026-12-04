var measurements = args.Contains("--ramp-timing") ? RampTimingMeasurements.Run(args[Array.IndexOf(args, "--ramp-timing") + 1])
    : args.Contains("--monitor-devices") ? await MonitorResilienceMeasurements.RunAsync()
    : args.Contains("--jingle-monitor") ? await JingleMonitorMeasurements.RunAsync()
    : args.Contains("--microphone-timing") ? await MicrophoneTimingMeasurements.RunAsync() : await RadioAudioMeasurements.RunAsync();
Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(measurements,
    new System.Text.Json.JsonSerializerOptions { WriteIndented = true }));
