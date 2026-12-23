import test from 'node:test';
import assert from 'node:assert/strict';

import { KNOWLEDGE_SECTIONS, NAV_TIPS, PAGE_TIPS, TOUR_STEPS } from '../lib/knowledge';
import { NAV_DESTINATIONS, REFERENCE_DESTINATIONS, ROUTES } from '../routes';

test('the knowledge page explains models and the carrier cast', () => {
  const text = KNOWLEDGE_SECTIONS.flatMap((section) => section.body).join(' ');
  assert.match(text, /BaseModel/);
  assert.match(text, /LoRA Adapter/);
  assert.match(text, /int4/);
  assert.match(text, /PCBWay/);
  assert.match(text, /does not fabricate a custom ASIC/);
  assert.match(text, /vector database/);
  assert.match(text, /PCA projection/);
  assert.match(text, /named run/);
  assert.match(text, /harbor-lore/);
  assert.match(text, /PCIe/);
  assert.match(text, /XC7A35T/);
  assert.match(text, /CSG325/);
  assert.match(text, /bypass capacitors/);
  assert.match(text, /buck inductor/);
  assert.match(text, /fitted by hand/);
  assert.match(text, /does not include a PCIe endpoint bitstream/);
  assert.match(text, /fact_change\.blocks_promotion/);
  assert.match(text, /cannot chat or run an Agent/);
  assert.doesNotMatch(text, /Armada does not build the PCIe card/);
  assert.doesNotMatch(text, /not part of this dashboard build/);
});

test('every navigation destination has a tooltip', () => {
  for (const destination of [...NAV_DESTINATIONS, ...REFERENCE_DESTINATIONS]) {
    assert.ok(NAV_TIPS[destination.path], `${destination.path} has no tooltip`);
  }
  assert.equal(Object.keys(PAGE_TIPS).length, 7);
});

test('every tutorial step lands on a mounted route and names a spotlight target', () => {
  const paths = new Set(ROUTES.map((entry) => entry.path));
  assert.ok(TOUR_STEPS.length >= 8);
  for (const step of TOUR_STEPS) {
    assert.ok(paths.has(step.path), `${step.id} points at unmounted ${step.path}`);
    assert.ok(step.target.length > 0, `${step.id} has no spotlight target`);
    assert.ok(step.body.length > 20, `${step.id} has no explanation`);
  }
});
