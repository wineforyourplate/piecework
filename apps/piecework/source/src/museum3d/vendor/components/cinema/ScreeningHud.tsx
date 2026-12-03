// Piecework: the films corner is removed. useScreening always reports no films.
import type { RefObject } from "react";
import type { CinemaRuntime } from "./cinema-runtime";

type Status = "idle" | "loading" | "playing" | "paused";
const noop = () => {};
const runtime: RefObject<CinemaRuntime | null> = { current: null };
export function useScreening(_films: unknown[], _layout: unknown) {
  const state: { status: Status; film: null } = { status: "idle", film: null };
  const deck = null as { seek(seconds: number): void } | null;
  return { films: [] as never[], deck, runtime, origin: "", deckKey: "", state, toggle: noop, next: noop, start: noop, play: noop };
}
export function ScreeningHud(_props: Record<string, unknown>) {
  return null;
}
