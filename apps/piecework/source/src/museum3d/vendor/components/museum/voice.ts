// Piecework: settings.ts still reads the guide's voice list; the voices themselves are removed.
export const NATURAL_VOICES = [{ id: "alba", name: "Alba" }] as const;
export function voiceInfo(id: string) {
  return NATURAL_VOICES.find((v) => v.id === id);
}
