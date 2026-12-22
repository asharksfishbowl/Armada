import test from 'node:test';
import assert from 'node:assert/strict';

import {
  boardCameraPosition,
  castPackagePath,
  castSceneColors,
  estimateCastCost,
  fpgaSpecLine,
  headerGrid,
  packageShape,
  passiveDisplaySize,
  schematicHalfHeight,
  weightTone,
} from '../lib/castView';

test('the PCBWay download stays on the same-origin forge prefix', () => {
  assert.equal(castPackagePath('abc/def'), '/forge/casts/abc%2Fdef/package');
});

test('int4 weight tones stay inside the blue ramp', () => {
  assert.equal(weightTone(-7), 'rgb(20, 50, 70)');
  assert.equal(weightTone(7), 'rgb(60, 173, 240)');
  assert.equal(weightTone(99), weightTone(7));
  assert.equal(weightTone(-7, 'light'), 'rgb(70, 150, 190)');
  assert.equal(weightTone(7, 'light'), 'rgb(160, 220, 255)');
});

test('the light cast scene uses a deep plate and a bright chip', () => {
  const light = castSceneColors('light');
  const dark = castSceneColors('dark');
  assert.equal(light.board, '#0C4EAE');
  assert.equal(light.chip, '#7AF0FF');
  assert.equal(light.edge, '#F0C14A');
  assert.notEqual(light.board, light.ground);
  assert.notEqual(light.chip, light.board);
  assert.notEqual(light.edge, light.board);
  assert.equal(dark.chip, '#00B4FD');
  assert.equal(dark.edge, '#F0C14A');
  assert.equal(light.capacitor, '#C4A574');
  assert.equal(dark.led, '#3DDC84');
  assert.equal(dark.inductor, '#8A8F98');
});

test('the cost estimate scales parts and fabrication with board count', () => {
  const one = estimateCastCost({
    boards: 1,
    assembly: false,
    lines: [{ id: 'U1', label: 'U1', quantity: 1, unitUsd: 8.5 }],
    fabSetupUsd: 5,
    fabPerBoardUsd: 2.4,
    assemblyPerBoardUsd: 8,
  });
  assert.equal(one.partsUsd, 8.5);
  assert.equal(one.fabUsd, 7.4);
  assert.equal(one.assemblyUsd, 0);
  assert.equal(one.totalUsd, 15.9);

  const five = estimateCastCost({
    boards: 5,
    assembly: true,
    lines: [{ id: 'U1', label: 'U1', quantity: 1, unitUsd: 8.5 }],
    fabSetupUsd: 5,
    fabPerBoardUsd: 2.4,
    assemblyPerBoardUsd: 8,
  });
  assert.equal(five.partsUsd, 42.5);
  assert.equal(five.fabUsd, 17);
  assert.equal(five.assemblyUsd, 40);
  assert.equal(five.totalUsd, 99.5);
  assert.equal(five.perBoardUsd, 19.9);
});

test('each cast package maps to the shape that package has on a board', () => {
  assert.equal(packageShape('0603', 'C1'), 'chip');
  assert.equal(packageShape('0603', 'D1'), 'led');
  assert.equal(packageShape('SOIC-8', 'U3'), 'soic');
  assert.equal(packageShape('SOP-8', 'U2'), 'soic');
  assert.equal(packageShape('SOT-23-6', 'U6'), 'sot');
  assert.equal(packageShape('QFN-48', 'U1'), 'qfn');
  assert.equal(packageShape('CSG325', 'U1'), 'bga');
  assert.equal(packageShape('USB-C', 'J1'), 'usb');
  assert.equal(packageShape('Edge fingers', 'J1'), 'edge');
  assert.equal(packageShape('2x7 2.54mm', 'J2'), 'header');
  assert.equal(packageShape('4x4mm', 'L1'), 'inductor');
  assert.deepEqual(headerGrid('1x6 2.54mm'), { rows: 1, cols: 6 });
  assert.deepEqual(headerGrid('2x7 2.54mm'), { rows: 2, cols: 7 });
});

test('a passive stays large enough to see on the fitted board', () => {
  const usb = passiveDisplaySize(1.6, 0.8, [100, 70]);
  const pcie = passiveDisplaySize(1.0, 0.5, [167.65, 68.9]);
  assert.ok(usb[0] > 1.6 && usb[1] > 0.8);
  assert.ok(pcie[0] > usb[0]);
  assert.deepEqual(passiveDisplaySize(8, 7.5, [100, 70]), [8, 7.5]);
});

test('the PCIe card camera pulls back and the FPGA line drops missing single-port RAM', () => {
  assert.deepEqual(boardCameraPosition([100, 70]), [48, 62, 78]);
  const [x, y, z] = boardCameraPosition([167.65, 68.9]);
  assert.ok(x > 48 && y > 62 && z > 78);
  assert.ok(x < 48 * (167.65 / 100));
  const usb = schematicHalfHeight([100, 70], 640, 320);
  const pcieWide = schematicHalfHeight([167.65, 68.9], 640, 320);
  const pcieNarrow = schematicHalfHeight([167.65, 68.9], 390, 240);
  assert.ok(usb >= 46);
  assert.ok(pcieWide > 50);
  assert.ok(pcieNarrow > pcieWide);
  assert.match(
    fpgaSpecLine({ fpga_logic_cells: 5280, fpga_ebr_kbits: 120, fpga_spram_kbits: 1024 }),
    /5,?280 logic cells, 120 Kbit block RAM, 1,?024 Kbit single-port RAM/,
  );
  assert.match(
    fpgaSpecLine({ fpga_logic_cells: 33280, fpga_ebr_kbits: 1800, fpga_spram_kbits: 0 }),
    /33,?280 logic cells, 1,?800 Kbit block RAM$/,
  );
});
