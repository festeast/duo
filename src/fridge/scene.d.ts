export type Entry = { id: string; name: string; date: string; slot?: number; x?: number }
export type FridgeScene = {
  sync(list: Entry[]): void
  setPhotos(map: Record<string, string>): void
  spotFor(name: string): { slot: number; x: number; place: string } | null
  deselect(): void
  select(id: string): void
  zoom(k: number): void
  home(): void
  toggleDoor(): boolean
  openDoor(): void
  destroy(): void
}
export function createFridge(
  container: HTMLElement,
  floatEl: HTMLElement,
  cb: { select(id: string | null): void; move(id: string, slot: number, x: number): void; say(text: string): void },
): FridgeScene
export const FOODS: { name: string; place: string; days: number }[]
export function readPhoto(file: File): Promise<string>
