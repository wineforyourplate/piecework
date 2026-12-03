// Piecework: the museum's music is removed. Same exports, no sound.
export function duckMusic(_level?: number, _seconds?: number): void {}
export function musicMuted(): boolean {
  return true;
}
export function MuseumAudio(_props: Record<string, unknown>) {
  return null;
}
