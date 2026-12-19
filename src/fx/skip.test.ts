import { describe, expect, it } from 'vitest';
import { isSkipKey, type KeyPress } from './skip';

const press = (key: string, more: Partial<KeyPress> = {}): KeyPress => ({ key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...more });

describe('isSkipKey (review UX-5)', () => {
  it('skips on an ordinary key, Space, Enter and Escape', () => {
    for (const key of ['a', 'R', '1', ' ', 'Enter', 'Escape', 'ArrowRight']) expect(isSkipKey(press(key)), key).toBe(true);
  });

  it('never skips on a modifier pressed alone', () => {
    for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'NumLock', 'OS']) expect(isSkipKey(press(key)), key).toBe(false);
  });

  it('never skips on a shortcut, a key held down or a browser function key', () => {
    expect(isSkipKey(press('r', { ctrlKey: true }))).toBe(false);
    expect(isSkipKey(press('l', { metaKey: true }))).toBe(false);
    expect(isSkipKey(press('ArrowLeft', { altKey: true }))).toBe(false);
    expect(isSkipKey(press('a', { repeat: true }))).toBe(false);
    for (const key of ['F1', 'F5', 'F11', 'F12']) expect(isSkipKey(press(key)), key).toBe(false);
  });

  it('still skips on Shift with a letter, which types a capital', () => {
    expect(isSkipKey(press('A'))).toBe(true);
  });
});
