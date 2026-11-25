import type { Recording } from '../core/types';

export function downloadRecording(recording: Recording, date: Date): void {
  const blob = new Blob([JSON.stringify(recording)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = recordingFileName(date);
  link.click();
  // The browser may still be reading the blob right after click().
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** contador67-YYYYMMDD-HHMMSS.json, in local time. */
export function recordingFileName(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `contador67-${day}-${time}.json`;
}
