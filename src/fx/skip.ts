// Which key presses skip an animation (a finisher, a NEW CHALLENGER card). A key held down
// from the screen before, a modifier pressed alone (screen-reader users press them often),
// a shortcut with Ctrl, Alt or Meta, and the browser's function keys (F5 reloads) never do
// (review UX-5).
export const MODIFIERS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'NumLock', 'ScrollLock', 'OS']);

export type KeyPress = Readonly<{ key: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }>;

export function isSkipKey(e: KeyPress): boolean {
  return !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !MODIFIERS.has(e.key) && !/^F\d{1,2}$/.test(e.key);
}
