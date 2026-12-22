/**
 * Three-axis map of one Corpus.
 *
 * Each point is a chunk embedding projected by PCA. Dragging rotates the view. The
 * nearest chunks listed under a query are ranked by cosine similarity in all 384
 * dimensions, which is the vector half of retrieval. The picture itself is a projection.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import { ApiError, fetchCorpusMap, type CorpusMapData, type CorpusMapPoint } from '../lib/api';
import { cosineLabel, mapExtent, placeCoord, varianceLabel } from '../lib/corpusMap';

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function CorpusMap({ corpusId, chunkCount, reloadKey }: { corpusId: string; chunkCount: number; reloadKey: string }) {
  const host = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<CorpusMapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [pendingQuery, setPendingQuery] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchCorpusMap(corpusId)
      .then((next) => {
        if (cancelled) return;
        setMap(next);
        setSelectedId(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [corpusId, reloadKey, chunkCount]);

  const selected = useMemo(
    () => map?.points.find((point) => point.chunk_id === selectedId) ?? null,
    [map, selectedId],
  );
  const neighborIds = useMemo(
    () => new Set(map?.query?.neighbors.map((neighbor) => neighbor.chunk_id) ?? []),
    [map],
  );

  useEffect(() => {
    const node = host.current;
    if (!node || !map || map.points.length === 0) return;

    const width = node.clientWidth || 420;
    const height = width < 420 ? 220 : 280;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(token('--surface-2') || '#0B1730');

    const coords = map.points.map((point) => ({ x: point.x, y: point.y, z: point.z }));
    if (map.query) coords.push({ x: map.query.x, y: map.query.y, z: map.query.z });
    const extent = mapExtent(coords);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 20);
    camera.position.set(1.7, 1.25, 2.1);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    node.replaceChildren(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    const chunkColor = new THREE.Color(token('--fg-muted') || '#B7D7F5');
    const nearColor = new THREE.Color(token('--accent') || '#00B4FD');
    const selectedColor = new THREE.Color(token('--status-good') || '#34D399');
    const queryColor = new THREE.Color(token('--status-warn') || '#F2B33D');

    const meshes: THREE.Mesh[] = [];
    for (const point of map.points) {
      const placed = placeCoord(point, extent);
      const near = neighborIds.has(point.chunk_id);
      const chosen = point.chunk_id === selectedId;
      const radius = chosen ? 0.055 : near ? 0.045 : 0.032;
      const material = new THREE.MeshBasicMaterial({
        color: chosen ? selectedColor : near ? nearColor : chunkColor,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 12), material);
      mesh.position.set(placed.x, placed.y, placed.z);
      mesh.userData.chunkId = point.chunk_id;
      group.add(mesh);
      meshes.push(mesh);
    }

    if (map.query) {
      const placed = placeCoord(map.query, extent);
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.07),
        new THREE.MeshBasicMaterial({ color: queryColor }),
      );
      marker.position.set(placed.x, placed.y, placed.z);
      group.add(marker);
    }

    const axis = new THREE.AxesHelper(0.9);
    group.add(axis);

    group.rotation.y = 0.45;
    group.rotation.x = -0.25;
    renderer.render(scene, camera);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (event: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      group.rotation.y += dx * 0.01;
      group.rotation.x += dy * 0.01;
      lastX = event.clientX;
      lastY = event.clientY;
      renderer.render(scene, camera);
    };
    const onUp = (event: PointerEvent) => {
      dragging = false;
      if (moved) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(meshes, false)[0];
      const chunkId = hit?.object.userData.chunkId;
      if (typeof chunkId === 'string') setSelectedId(chunkId);
    };

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      renderer.dispose();
      node.replaceChildren();
    };
  }, [map, neighborIds, selectedId, themeTick]);

  async function placeQuery() {
    const text = query.trim();
    if (text === '') return;
    setPendingQuery(true);
    setError(null);
    try {
      const next = await fetchCorpusMap(corpusId, text);
      setMap(next);
      const nearest = next.query?.neighbors[0]?.chunk_id ?? null;
      setSelectedId(nearest);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setPendingQuery(false);
    }
  }

  if (chunkCount === 0) {
    return (
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
        Ingest this corpus to place each chunk on the map. Until chunks exist, there is no vector space to draw.
      </p>
    );
  }

  return (
    <div className="corpus-map">
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
        Each point is one chunk. The three axes are a PCA projection of the 384-dimension embedding.
        Distance on this map is approximate. A query lists the nearest chunks by cosine similarity in
        the full space. That rank is the vector channel. Agent retrieval also uses full-text search.
      </p>
      {map ? (
        <p className="text-micro" style={{ color: 'var(--fg-dim)' }}>
          {varianceLabel(map.variance)}
          {map.truncated ? ` · showing ${map.plotted} of ${map.chunk_count} chunks` : ` · ${map.chunk_count} ${map.chunk_count === 1 ? 'chunk' : 'chunks'}`}
        </p>
      ) : null}

      <div ref={host} className="corpus-map-canvas" aria-label="Corpus embedding map" />

      <div className="corpus-map-legend text-micro">
        <span><i className="corpus-map-swatch" style={{ background: 'var(--fg-muted)' }} /> chunk</span>
        <span><i className="corpus-map-swatch" style={{ background: 'var(--accent)' }} /> nearest to the query</span>
        <span><i className="corpus-map-swatch corpus-map-swatch-query" /> query</span>
      </div>

      <form
        className="corpus-map-query"
        onSubmit={(event) => {
          event.preventDefault();
          void placeQuery();
        }}
      >
        <input
          className="input"
          value={query}
          placeholder="Place a query on the map"
          aria-label="Query text"
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={query.trim() === '' || pendingQuery || chunkCount === 0}>
          {pendingQuery ? 'Placing…' : 'Place query'}
        </button>
      </form>

      {loading ? <p className="text-body-sm">Loading the map…</p> : null}
      {error ? <p className="text-body-sm" style={{ color: 'var(--status-fault)' }}>{error}</p> : null}

      {map && map.points.length > 0 ? (
        <label className="text-body-sm corpus-map-pick">
          Chunk
          <select
            className="input"
            value={selectedId ?? ''}
            onChange={(event) => setSelectedId(event.target.value || null)}
          >
            <option value="">Select a chunk</option>
            {map.points.map((point) => (
              <option key={point.chunk_id} value={point.chunk_id}>
                {point.source_path}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {selected ? <ChunkReadout point={selected} /> : null}

      {map?.query ? (
        <ol className="corpus-map-neighbors">
          {map.query.neighbors.map((neighbor) => (
            <li key={neighbor.chunk_id}>
              <button type="button" className="btn btn-quiet" onClick={() => setSelectedId(neighbor.chunk_id)}>
                {neighbor.source_path}
              </button>
              <span className="text-micro" style={{ color: 'var(--fg-muted)' }}>
                {cosineLabel(neighbor.similarity)}
                {neighbor.plotted ? '' : ' · not on the plotted sample'}
              </span>
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: 'var(--space-1) 0 0' }}>
                {neighbor.preview}
              </p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function ChunkReadout({ point }: { point: CorpusMapPoint }) {
  const lines =
    point.start_line && point.end_line ? ` · lines ${point.start_line}–${point.end_line}` : '';
  return (
    <div className="corpus-map-readout">
      <div className="text-mono-body">{point.source_path}{lines}</div>
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: 'var(--space-1) 0 0' }}>
        {point.preview}
      </p>
    </div>
  );
}
