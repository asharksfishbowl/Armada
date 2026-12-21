/**
 * Three.js view of one cast: the carrier board, the weight die, or the schematic.
 *
 * Rendered on the Models page. The canvas shortens below 520px of width so the cast
 * controls stay on screen with the shortlist table.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

import { castSceneColors, weightTone, type CastTheme, type CastViewName } from '../lib/castView';

export interface CastPart {
  ref: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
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
}: {
  view: CastViewName;
  schematic: CastSchematic;
  weights: number[];
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const [themeTick, setThemeTick] = useState(0);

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
        ? schematicCamera(width, height)
        : new THREE.PerspectiveCamera(38, width / height, 0.1, 500);
    if (view === 'die') camera.position.set(24, 30, 34);
    else if (view === 'board') camera.position.set(48, 62, 78);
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
      drawBoard(scene, schematic, view === 'schematic', theme);
    }

    // Requirement 13 — if it moves, it is live. A finished cast is not live, so the
    // board renders once and stays still. Dragging is inspection, not a status.
    scene.rotation.y = view === 'schematic' ? 0 : 0.4;
    renderer.render(scene, camera);

    let dragging = false;
    let lastX = 0;
    const onDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      scene.rotation.y += (event.clientX - lastX) * 0.01;
      lastX = event.clientX;
      renderer.render(scene, camera);
    };
    const onUp = () => {
      dragging = false;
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
  }, [view, schematic, weights, themeTick]);

  return <div ref={host} className="cast-canvas" />;
}

function schematicCamera(width: number, height: number): THREE.OrthographicCamera {
  const halfH = 46;
  const halfW = halfH * (width / height);
  const camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 200);
  camera.position.set(0, 80, 0);
  return camera;
}

function drawBoard(scene: THREE.Scene, schematic: CastSchematic, flat: boolean, theme: CastTheme): void {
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
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(part.w, flat ? 0.6 : chip ? 2.8 : 2.2, part.h),
      new THREE.MeshStandardMaterial({
        color: chip ? colors.chip : colors.part,
        emissive: chip ? colors.chip : '#000000',
        emissiveIntensity: chip ? (theme === 'light' ? 0.35 : 0.22) : 0,
      }),
    );
    mesh.position.set(part.x - boardW / 2, flat ? 0.6 : chip ? 2.7 : 2.4, boardH / 2 - part.y);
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
