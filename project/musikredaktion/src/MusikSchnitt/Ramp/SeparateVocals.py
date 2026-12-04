"""Offline-CPU-Arbeiter: kanonische Stereo-PCM-Datei → isolierte Stimmspur.

Die Dateiuhr kommt vom NAudio-Decoder des aufrufenden Clients. Keine MP3-
Dekodierung, kein Netzwerk, keine Modellnachladung und keine Musik-Tags hier.
"""
import argparse
import contextlib
import ctypes
import hashlib
import json
import sys
from pathlib import Path


def no_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo', 'urllib.Request'):
        raise RuntimeError('Der Ramp-Arbeiter verwendet kein Netzwerk.')


sys.addaudithook(no_network)


@contextlib.contextmanager
def runtime_lease():
    # Gemeinsame Leser dürfen parallel analysieren. Der Vorbereiter benötigt
    # denselben Pfad exklusiv; ein Prozessende gibt den Betriebssystemhandle frei.
    from ctypes import wintypes
    runtime = Path(__file__).resolve().parent
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD,
                                  wintypes.LPVOID, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    kernel.CreateFileW.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    handle = kernel.CreateFileW(str(runtime.with_name(runtime.name + '.lock')), 0x80000000, 1, None, 4, 0x80, None)
    if handle == ctypes.c_void_p(-1).value:
        raise OSError('Die Ramp-Runtime wird gerade vorbereitet.')
    try:
        yield
    finally:
        kernel.CloseHandle(handle)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--model', required=True)
    args = parser.parse_args()
    model_path = Path(args.model).resolve()
    with model_path.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != '8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4':
            raise ValueError('Das Ramp-Modell stimmt nicht mit dem freigegebenen Stand überein.')
    import numpy as np
    import torch
    from demucs.apply import apply_model
    from demucs.states import load_model
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    torch.manual_seed(0)
    # Ausschließlich das zuvor voll gehashte, fest mitgelieferte Herstellerpaket.
    package = torch.load(model_path, map_location='cpu', weights_only=False)
    model = load_model(package, strict=True).cpu().eval()
    waveform = np.fromfile(args.input, dtype='<f4')
    if len(waveform) < 88200 or len(waveform) > 120 * 88200 or len(waveform) % 2 or not np.isfinite(waveform).all():
        raise ValueError('Ungültiger kanonischer Prüfausschnitt.')
    waveform = torch.from_numpy(waveform.reshape(-1, 2).T.copy())
    reference = waveform.mean(0)
    mean, std = reference.mean(), reference.std()
    if float(std) < 1e-8:
        vocal = torch.zeros_like(waveform)
    else:
        print('Stimme wird lokal von der Musik getrennt …', flush=True)
        with torch.inference_mode():
            sources = apply_model(model, ((waveform - mean) / std)[None], device='cpu', shifts=0,
                                  split=True, overlap=.25, num_workers=0, progress=False)[0]
        vocal = sources[model.sources.index('vocals')] * std + mean
    result = vocal.T.contiguous().numpy()
    if result.shape != (waveform.shape[1], 2) or not np.isfinite(result).all():
        raise ValueError('Die Stimmspur ist unvollständig.')
    result.astype('<f4').tofile(args.output)
    print(json.dumps({'samples': len(result), 'sampleRate': 44100, 'channels': 2, 'networkUsed': False}), flush=True)


if __name__ == '__main__':
    try:
        with runtime_lease():
            main()
    except Exception:
        # Keine privaten Pfade oder fremden Tracebacks in Produktstatus oder Logs.
        print('Die lokale Stimmseparation konnte nicht abgeschlossen werden.', file=sys.stderr, flush=True)
        sys.exit(1)
