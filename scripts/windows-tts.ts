import { spawn } from 'node:child_process';
import { join } from 'node:path';

const command = Buffer.from(`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$reply = [Console]::In.ReadToEnd()
$speech = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$wav = [System.IO.MemoryStream]::new()
try {
  $speech.SelectVoice('Microsoft Zira Desktop')
  $speech.SetOutputToWaveStream($wav)
  $speech.Speak($reply)
  $speech.SetOutputToNull()
  $wav.Position = 0
  $wav.CopyTo([Console]::OpenStandardOutput())
} finally {
  $speech.Dispose()
  $wav.Dispose()
}
`, 'utf16le').toString('base64');

export function createWindowsTts() {
  if (process.platform !== 'win32') throw new Error('Zira playback requires Windows.');
  const executable = join(process.env.SystemRoot ?? 'C:\\Windows',
    'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  let busy = false;
  return async (reply: string, signal: AbortSignal): Promise<Buffer> => {
    signal.throwIfAborted();
    if (busy || !reply.trim() || reply.length > 1000 || reply.includes('\0')) {
      throw new Error('Local synthesis is unavailable.');
    }
    return new Promise((resolve, reject) => {
      const child = spawn(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', command],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], shell: false });
      busy = true;
      const chunks: Buffer[] = [];
      let size = 0;
      function stop() {
        child.kill();
        reject(new Error('Local synthesis interrupted.'));
      }
      const timer = setTimeout(stop, 12_000);
      signal.addEventListener('abort', stop, { once: true });
      child.once('error', reject);
      child.stdin.on('error', stop);
      child.stdout.on('error', stop);
      child.stdout.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 4_000_000) stop();
        else chunks.push(chunk);
      });
      child.once('close', code => {
        busy = false;
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        if (code !== 0 || signal.aborted || size > 4_000_000) {
          reject(new Error('Local synthesis failed.'));
          return;
        }
        const wav = Buffer.concat(chunks, size);
        if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
          reject(new Error('Invalid local WAV.'));
          return;
        }
        resolve(wav);
      });
      child.stdin.end(reply, 'utf8');
    });
  };
}
