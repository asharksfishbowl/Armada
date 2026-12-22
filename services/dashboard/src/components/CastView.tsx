/**
 * Three.js view of one cast: the selected board, the weight die, or the schematic.
 *
 * Rendered on the Models page. The canvas shortens below 520px of width so the cast
 * controls stay on screen with the shortlist table.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

import {
  boardCameraPosition,
  castSceneColors,
  headerGrid,
  packageShape,
  passiveDisplaySize,
  schematicHalfHeight,
  weightTone,
  type CastTheme,
  type CastViewName,
} from '../lib/castView';

export interface CastPart {
  ref: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  role?: string;
  function?: string;
  manufacturer?: string;
  mpn?: string;
  package?: string;
  specs?: string[];
}

export interface CastNet {
  name: string;
  points: number[][];
}

export interface CastSchematic {
  board_mm: [number, number];
  parts: CastPart[];
  nets: CastNet[];
}

export function CastView({
  view,
  schematic,
  weights,
  selectedRef,
  onSelect,
}: {
  view: CastViewName;
  schematic: CastSchematic;
  weights: number[];
  selectedRef: string | null;
  onSelect: (ref: string | null) => void;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const [themeTick, setThemeTick] = useState(0);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const bump = () => setThemeTick((value) => value + 1);
    window.addEventListener('armada-theme', bump);
    window.addEventListener('resize', bump);
    return () => {
      window.removeEventListener('armada-theme', bump);
      window.removeEventListener('resize', bump);
    };
  }, []);

  useEffect(() => {
    const node = host.current;
    if (!node) return;

    const width = node.clientWidth || 640;
    const height = width < 520 ? 240 : 320;
    const scene = new THREE.Scene();
    const theme: CastTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const colors = castSceneColors(theme);
    scene.background = new THREE.Color(colors.ground);
    const camera =
      view === 'schematic'
        ? schematicCamera(width, height, schematic.board_mm)
        : new THREE.PerspectiveCamera(38, width / height, 0.1, 800);
    if (view === 'die') camera.position.set(24, 30, 34);
    else if (view === 'board') camera.position.set(...boardCameraPosition(schematic.board_mm));
    if (view === 'schematic') camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    node.replaceChildren(renderer.domElement);

    // Scene lights stay bright in both themes. --fg flips to dark ink in the light theme,
    // and using it here renders the board and die nearly black.
    scene.add(new THREE.AmbientLight('#E6F4FF', 0.78));
    const key = new THREE.DirectionalLight('#F4FBFF', 0.9);
    key.position.set(40, 80, 30);
    scene.add(key);

    if (view === 'die') {
      drawDie(scene, weights, theme);
    } else {
      drawBoard(scene, schematic, view === 'schematic', theme, selectedRef);
    }

    // Requirement 13 — if it moves, it is live. A finished cast is not live, so the
    // board renders once and stays still. Dragging is inspection, not a status.
    scene.rotation.y = view === 'schematic' ? 0 : 0.4;
    renderer.render(scene, camera);

    let dragging = false;
    let moved = false;
    let lastX = 0;
    let startX = 0;
    let startY = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onDown = (event: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = event.clientX;
      startX = event.clientX;
      startY = event.clientY;
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 4) moved = true;
      scene.rotation.y += (event.clientX - lastX) * 0.01;
      lastX = event.clientX;
      renderer.render(scene, camera);
    };
    const onUp = (event: PointerEvent) => {
      // pointerup is on the window so a drag can finish outside the canvas. A click on
      // the schematic button must not clear the selected part.
      const startedOnCanvas = dragging;
      dragging = false;
      if (!startedOnCanvas || moved || view === 'die') return;
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(scene.children, true).find((item) => partRef(item.object));
      onSelectRef.current(hit ? partRef(hit.object) : null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    return () => {
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      node.replaceChildren();
    };
  }, [view, schematic, weights, themeTick, selectedRef]);

  return <div ref={host} className="cast-canvas" />;
}

function schematicCamera(
  width: number,
  height: number,
  boardMm: readonly [number, number],
): THREE.OrthographicCamera {
  const halfH = schematicHalfHeight(boardMm, width, height);
  const halfW = halfH * (width / height);
  const camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 200);
  camera.position.set(0, 80, 0);
  return camera;
}

function drawBoard(
  scene: THREE.Scene,
  schematic: CastSchematic,
  flat: boolean,
  theme: CastTheme,
  selectedRef: string | null,
): void {
  const colors = castSceneColors(theme);
  const [boardW, boardH] = schematic.board_mm;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(boardW, flat ? 0.4 : 1.6, boardH),
    new THREE.MeshStandardMaterial({ color: colors.board }),
  );
  board.position.y = flat ? 0 : 0.8;
  scene.add(board);

  for (const part of schematic.parts) {
    scene.add(buildPart(part, schematic.board_mm, flat, theme, selectedRef, colors));
  }

  for (const net of schematic.nets) {
    const points = net.points.map(
      ([x, y]) => new THREE.Vector3((x ?? 0) - boardW / 2, flat ? 0.5 : 1.8, boardH / 2 - (y ?? 0)),
    );
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    scene.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: colors.trace })));
  }
}

function partRef(object: THREE.Object3D | null): string | null {
  let current = object;
  while (current) {
    if (typeof current.userData.ref === 'string') return current.userData.ref;
    current = current.parent;
  }
  return null;
}

function buildPart(
  part: CastPart,
  boardMm: readonly [number, number],
  flat: boolean,
  theme: CastTheme,
  selectedRef: string | null,
  colors: ReturnType<typeof castSceneColors>,
): THREE.Group {
  const [boardW, boardH] = boardMm;
  const shape = packageShape(part.package, part.ref);
  const chip = part.ref === 'U1';
  const passive = shape === 'chip' || shape === 'led';
  const selected = part.ref === selectedRef;
  const dimmed = selectedRef !== null && !selected;
  const opacity = dimmed ? (shape === 'edge' ? 0.82 : passive ? 0.92 : 0.62) : 1;
  const [drawW, drawD] = passive ? passiveDisplaySize(part.w, part.h, boardMm) : [part.w, part.h];
  const group = new THREE.Group();
  group.userData.ref = part.ref;
  group.position.set(part.x - boardW / 2, 0, boardH / 2 - part.y);

  const bodyColor = selected ? colors.trace : chip ? colors.chip : shape === 'edge' ? colors.edge : partColor(part.ref, colors);
  const body = (color: string, metal = 0.05) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness: metal,
      roughness: metal > 0.4 ? 0.35 : 0.62,
      emissive: selected || chip ? colors.chip : '#000000',
      emissiveIntensity: selected ? 0.55 : chip ? (theme === 'light' ? 0.28 : 0.18) : 0,
      transparent: dimmed,
      opacity,
    });
  const add = (mesh: THREE.Mesh) => {
    mesh.userData.ref = part.ref;
    group.add(mesh);
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, metal = 0.05) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), body(color, metal));
    mesh.position.set(x, y, z);
    add(mesh);
  };

  const baseY = flat ? 0.35 : 1.6;
  if (shape === 'chip' || shape === 'led') {
    const height = flat ? 0.7 : 1.05;
    const cap = Math.max(drawW * 0.22, 0.35);
    box(drawW - cap * 1.4, height, drawD, 0, baseY + height / 2, 0, bodyColor);
    box(cap, height * 1.05, drawD * 1.02, -drawW / 2 + cap / 2, baseY + height / 2, 0, '#D5D8DE', 0.75);
    box(cap, height * 1.05, drawD * 1.02, drawW / 2 - cap / 2, baseY + height / 2, 0, '#D5D8DE', 0.75);
    if (shape === 'led') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(drawW, drawD) * 0.28, 12, 8), body(colors.led));
      dome.position.set(0, baseY + height + 0.15, 0);
      add(dome);
    }
  } else if (shape === 'soic' || shape === 'sot') {
    const height = flat ? 0.8 : shape === 'sot' ? 1.3 : 1.7;
    const pins = shape === 'soic' ? 8 : sotPins(part.package);
    box(drawW * 0.72, height, drawD * 0.78, 0, baseY + height / 2, 0, bodyColor);
    const sideCount = shape === 'soic' ? pins / 2 : Math.ceil(pins / 2);
    const otherCount = shape === 'soic' ? pins / 2 : Math.floor(pins / 2);
    const placeLeads = (count: number, sign: number) => {
      for (let index = 0; index < count; index += 1) {
        const t = count === 1 ? 0 : index / (count - 1) - 0.5;
        if (drawD >= drawW) {
          box(drawW * 0.28, height * 0.28, Math.max(drawD * 0.08, 0.28), sign * drawW * 0.46, baseY + height * 0.18, t * drawD * 0.7, '#C5CDD6', 0.8);
        } else {
          box(Math.max(drawW * 0.08, 0.28), height * 0.28, drawD * 0.28, t * drawW * 0.7, baseY + height * 0.18, sign * drawD * 0.46, '#C5CDD6', 0.8);
        }
      }
    };
    placeLeads(sideCount, -1);
    placeLeads(otherCount, 1);
  } else if (shape === 'qfn' || shape === 'bga') {
    const height = flat ? 0.9 : chip ? 2.2 : 1.6;
    box(drawW, height, drawD, 0, baseY + height / 2, 0, shape === 'bga' ? '#1C1C1C' : bodyColor);
    if (shape === 'bga') {
      box(drawW * 0.72, height * 0.28, drawD * 0.72, 0, baseY + height + 0.05, 0, selected ? colors.trace : '#C8CED6', 0.65);
    } else {
      const pads = 8;
      for (let index = 0; index < pads; index += 1) {
        const t = index / (pads - 1) - 0.5;
        box(0.42, 0.28, 0.7, t * drawW * 0.78, baseY + 0.16, -drawD / 2 - 0.12, '#D5D8DE', 0.75);
        box(0.42, 0.28, 0.7, t * drawW * 0.78, baseY + 0.16, drawD / 2 + 0.12, '#D5D8DE', 0.75);
        box(0.7, 0.28, 0.42, -drawW / 2 - 0.12, baseY + 0.16, t * drawD * 0.78, '#D5D8DE', 0.75);
        box(0.7, 0.28, 0.42, drawW / 2 + 0.12, baseY + 0.16, t * drawD * 0.78, '#D5D8DE', 0.75);
      }
    }
    box(0.45, 0.08, 0.45, -drawW * 0.32, baseY + height + 0.04, -drawD * 0.32, '#E8EEF4');
  } else if (shape === 'usb') {
    const height = flat ? 1.1 : 3.2;
    const shell = selected ? colors.trace : '#D5D8DE';
    box(drawW * 0.72, height, drawD, drawW * 0.08, baseY + height / 2, 0, shell, 0.85);
    box(drawW * 0.22, height * 0.72, drawD * 0.78, -drawW * 0.42, baseY + height * 0.48, 0, shell, 0.85);
    box(0.45, height * 0.42, drawD * 0.52, -drawW * 0.52, baseY + height * 0.48, 0, '#101010');
    box(drawW * 0.78, 0.14, drawD * 0.66, -drawW * 0.02, baseY + height + 0.02, 0, shell, 0.8);
    box(drawW * 0.58, 0.2, drawD * 0.42, -drawW * 0.02, baseY + height + 0.12, 0, '#101010');
  } else if (shape === 'edge') {
    const fingers = 18;
    for (let index = 0; index < fingers; index += 1) {
      const x = (index / (fingers - 1) - 0.5) * drawW * 0.92;
      box((drawW / fingers) * 0.55, flat ? 0.25 : 0.35, drawD * 0.72, x, baseY + 0.2, drawD * 0.12, selected ? colors.trace : colors.edge, 0.7);
    }
  } else if (shape === 'header') {
    const grid = headerGrid(part.package);
    const height = flat ? 0.7 : 2.4;
    box(drawW, height * 0.45, drawD, 0, baseY + height * 0.22, 0, selected ? colors.trace : '#1A1A1A');
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, height, 8), body('#D5D8DE', 0.8));
        pin.position.set(
          (col / Math.max(grid.cols - 1, 1) - 0.5) * drawW * 0.78,
          baseY + height * 0.55,
          (row / Math.max(grid.rows - 1, 1) - 0.5) * drawD * 0.45,
        );
        add(pin);
      }
    }
  } else if (shape === 'inductor') {
    const height = flat ? 0.9 : 2.1;
    box(drawW, height, drawD, 0, baseY + height / 2, 0, selected ? colors.trace : colors.inductor, 0.25);
    box(drawW * 0.7, height * 0.2, drawD * 0.7, 0, baseY + height + 0.05, 0, '#8E959E', 0.4);
  } else {
    const height = flat ? 0.8 : 2.2;
    box(drawW, height, drawD, 0, baseY + height / 2, 0, bodyColor);
  }
  return group;
}

function sotPins(pkg: string | undefined): number {
  const match = /SOT-23-(\d)/i.exec(pkg ?? '');
  if (match) return Number(match[1]);
  if ((pkg ?? '').toUpperCase().includes('SOT-223')) return 4;
  return 3;
}

function partColor(ref: string, colors: ReturnType<typeof castSceneColors>): string {
  if (ref.startsWith('C')) return colors.capacitor;
  if (ref.startsWith('R')) return colors.resistor;
  if (ref.startsWith('D')) return colors.led;
  if (ref.startsWith('FB')) return colors.ferrite;
  if (ref.startsWith('L')) return colors.inductor;
  return colors.part;
}

function drawDie(scene: THREE.Scene, weights: number[], theme: CastTheme): void {
  const colors = castSceneColors(theme);
  const substrate = new THREE.Mesh(
    new THREE.BoxGeometry(36, 1.2, 36),
    new THREE.MeshStandardMaterial({ color: colors.board }),
  );
  scene.add(substrate);
  const side = Math.max(1, Math.ceil(Math.sqrt(Math.max(weights.length, 1))));
  const cell = 28 / side;
  weights.slice(0, side * side).forEach((value, index) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(cell * 0.82, 0.6, cell * 0.82),
      new THREE.MeshStandardMaterial({ color: weightTone(value, theme) }),
    );
    const col = index % side;
    const row = Math.floor(index / side);
    mesh.position.set(-14 + col * cell + cell / 2, 1.1, -14 + row * cell + cell / 2);
    scene.add(mesh);
  });
}
