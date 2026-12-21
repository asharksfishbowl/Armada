import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveTheme } from '../lib/theme';
import { parseThemeTokens } from '../lib/color';
import { readFileSync } from 'node:fs';
import { sourceFile } from './source-root';

test('a stored theme wins over the system preference', () => {
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('dark', true), 'dark');
});

test('with no stored theme, the console follows the system preference', () => {
  assert.equal(resolveTheme(null, true), 'light');
  assert.equal(resolveTheme(null, false), 'dark');
  assert.equal(resolveTheme('sepia', false), 'dark');
});

test('light and dark token blocks stay separate', () => {
  const css = readFileSync(sourceFile('styles', 'tokens.css'), 'utf8');
  const dark = parseThemeTokens(css, 'dark');
  const light = parseThemeTokens(css, 'light');
  assert.equal(dark.get('--surface-0'), '#030712');
  assert.equal(light.get('--surface-0'), '#E7F0FB');
  assert.notEqual(dark.get('--accent'), light.get('--accent'));
});
