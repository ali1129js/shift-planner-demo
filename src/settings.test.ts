import { describe, expect, it } from 'vitest';
import {
  LINE_NAMES_KEY,
  ROTATION_KEY,
  defaultLineNames,
  loadLineNames,
  loadRotation,
} from './settings';

const store = (v: string | null) => ({ getItem: (k: string) => (k === LINE_NAMES_KEY ? v : null) });

describe('line name settings', () => {
  it('defaults to Line 1-4', () => {
    expect(defaultLineNames()).toEqual({
      '1': 'Linie 1',
      '2': 'Linie 2',
      '3': 'Linie 3',
      '4': 'Linie 4',
    });
    expect(loadLineNames(store(null))).toEqual(defaultLineNames());
  });
  it('ignores corrupt or invalid stored values', () => {
    expect(loadLineNames(store('{not json'))).toEqual(defaultLineNames());
    expect(loadLineNames(store(JSON.stringify({ '1': 42 })))).toEqual(defaultLineNames());
  });
});

describe('rotation setting', () => {
  const rot = (v: string | null) => ({ getItem: (k: string) => (k === ROTATION_KEY ? v : null) });
  it('defaults to backward', () => {
    expect(loadRotation(rot(null))).toBe('backward');
  });
  it('restores a saved direction', () => {
    expect(loadRotation(rot(JSON.stringify('forward')))).toBe('forward');
    expect(loadRotation(rot(JSON.stringify('backward')))).toBe('backward');
  });
  it('ignores corrupt or unknown values', () => {
    expect(loadRotation(rot('{nope'))).toBe('backward');
    expect(loadRotation(rot(JSON.stringify('sideways')))).toBe('backward');
    expect(loadRotation(rot(JSON.stringify(3)))).toBe('backward');
  });
});
