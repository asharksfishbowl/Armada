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
      const hit = raycaster.intersectObjects(scene.children, false).find((item) => item.object.userData.ref);
      onSelectRef.current(hit ? String(hit.object.userData.ref) : null);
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
    const chip = part.ref === 'U1';
    const edge = part.role === 'PCIe edge';
    const passive = /^(C|R|D|FB)\d/.test(part.ref);
    const selected = part.ref === selectedRef;
    const dimmed = selectedRef !== null && !selected;
    // True 0402 and 0603 bodies disappear on the fitted board. The viewer draws a
    // readable body. The BOM and placement file keep the real package size.
    const [drawW, drawD] = passive ? passiveDisplaySize(part.w, part.h, schematic.board_mm) : [part.w, part.h];
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(drawW, flat ? 0.8 : chip ? 2.8 : passive ? 1.1 : 2.2, drawD),
      new THREE.MeshStandardMaterial({
        color: selected ? colors.trace : chip ? colors.chip : edge ? colors.edge : partColor(part.ref, colors),
        emissive: selected || chip ? colors.chip : '#000000',
        emissiveIntensity: selected ? 0.7 : chip ? (theme === 'light' ? 0.35 : 0.22) : 0,
        transparent: dimmed,
        opacity: dimmed ? (edge ? 0.82 : passive ? 0.92 : 0.55) : 1,
      }),
    );
    mesh.userData.ref = part.ref;
    mesh.position.set(part.x - boardW / 2, flat ? 0.7 : chip ? 2.7 : passive ? 1.4 : 2.4, boardH / 2 - part.y);
    scene.add(mesh);
  }

  for (const net of schematic.nets) {
    const points = net.points.map(
      ([x, y]) => new THREE.Vector3((x ?? 0) - boardW / 2, flat ? 0.5 : 1.8, boardH / 2 - (y ?? 0)),
    );
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    scene.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: colors.trace })));
  }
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
