/**
 * Spotlight tutorial. The Tutorial button starts a tour that moves through the pipeline
 * and highlights the control each step is about.
 *
 * The overlay blocks the page while a step is open. Escape closes it. The highlighted
 * region is measured from a data-tour marker so the card stays next to the real control.
 */

import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { Icon } from './Icon';
import { Tip } from './Tip';
import { TOUR_STEPS } from '../lib/knowledge';

interface Spot {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TutorialButton({ onStart }: { onStart: () => void }) {
  return (
    <Tip text="Walk through Corpora, Training, Models, casting, Agents, and the Knowledge page." side="right">
      <button type="button" className="btn tutorial-button" data-tour="tutorial-button" onClick={onStart}>
        <Icon name="play" />
        Tutorial
      </button>
    </Tip>
  );
}

export function Tutorial({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<Spot | null>(null);
  const step = TOUR_STEPS[index] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (!open) return;
    setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open || !step) return;
    if (location.pathname !== step.path) navigate(step.path);
  }, [open, step, location.pathname, navigate]);

  useEffect(() => {
    if (!open || !step) return;

    const measure = () => {
      const named = document.querySelector(`[data-tour="${step.target}"]`);
      const node = named instanceof HTMLElement ? named : document.querySelector('[data-tour="app-content"]');
      if (!(node instanceof HTMLElement)) {
        setSpot(null);
        return;
      }
      node.scrollIntoView({ block: 'center', inline: 'nearest' });
      window.requestAnimationFrame(() => {
        const box = node.getBoundingClientRect();
        setSpot({
          top: Math.max(8, box.top - 6),
          left: Math.max(8, box.left - 6),
          width: Math.min(window.innerWidth - 16, box.width + 12),
          height: Math.min(window.innerHeight - 16, box.height + 12),
        });
      });
    };

    const timer = window.setTimeout(measure, 60);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step, location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(TOUR_STEPS.length - 1, value + 1));
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !step) return null;

  const last = index === TOUR_STEPS.length - 1;
  const cardWidth = Math.min(360, window.innerWidth - 32);
  const cardTop = spot ? Math.min(window.innerHeight - 220, spot.top + spot.height + 12) : 96;
  const cardLeft = spot ? Math.min(window.innerWidth - cardWidth - 16, Math.max(16, spot.left)) : 16;

  return (
    <div className="tour-root">
      {spot ? null : <div className="tour-scrim" />}
      {spot ? (
        <div
          className="tour-spot"
          style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }}
        />
      ) : null}
      <div
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        style={{ top: Math.max(16, cardTop), left: cardLeft, width: cardWidth }}
      >
        <p className="text-micro counter" style={{ color: 'var(--fg-muted)', margin: 0 }}>
          {index + 1} / {TOUR_STEPS.length}
        </p>
        <h2 id="tour-title" className="text-section" style={{ margin: 'var(--space-2) 0' }}>
          {step.title}
        </h2>
        <p className="text-body-sm" style={{ margin: '0 0 var(--space-3)' }}>
          {step.body}
        </p>
        <div className="tour-actions">
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Back
          </button>
          {last ? (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setIndex(index + 1)}>
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
