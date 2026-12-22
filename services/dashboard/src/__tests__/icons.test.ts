import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ICON_NAMES } from '../components/Icon';
import { NAV_DESTINATIONS, REFERENCE_DESTINATIONS } from '../routes';
import { sourceFile } from './source-root';

test('every navigation destination names an icon that exists', () => {
  const names = new Set<string>(ICON_NAMES);
  for (const destination of [...NAV_DESTINATIONS, ...REFERENCE_DESTINATIONS]) {
    assert.ok(names.has(destination.icon), `${destination.path} has no icon`);
  }
});

test('the theme toggle draws a sun and a moon rather than text alone', () => {
  const source = readFileSync(sourceFile('components', 'ThemeToggle.tsx'), 'utf8');
  assert.match(source, /name=\{theme === 'dark' \? 'sun' : 'moon'\}/);
  assert.match(source, /Light theme/);
  assert.match(source, /Dark theme/);
});
