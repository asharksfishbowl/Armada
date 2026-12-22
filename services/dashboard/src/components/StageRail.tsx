/**
 * The five-segment training rail — design-dashboard.md Requirements 83-87.
 *
 * Exactly one segment is pending-and-active at a time when a stage is in flight. Smoke
 * runs show Promote locked from the first frame, because run_kind is known at launch.
 */

import { StatusMark } from './StatusMark';
import type { Stage, StageState } from '../lib/trainingView';
import type { StatusHue, StatusMarkKind } from '../lib/status';

const LOOK: Record<StageState, { hue: StatusHue; mark: StatusMarkKind; label: string }> = {
  done: { hue: '--status-good', mark: 'disc-filled', label: 'done' },
  active: { hue: '--status-pending', mark: 'disc-half', label: 'active' },
  pending: { hue: '--status-neutral', mark: 'disc-hollow', label: 'pending' },
  failed: { hue: '--status-fault', mark: 'triangle', label: 'failed' },
  locked: { hue: '--status-neutral', mark: 'disc-hollow', label: 'locked' },
  skipped: { hue: '--status-neutral', mark: 'disc-slashed', label: 'skipped' },
  rejected: { hue: '--status-neutral', mark: 'disc-filled', label: 'rejected' },
};

export function StageRail({ stages }: { stages: Stage[] }) {
  return (
    <ol className="stage-rail">
      {stages.map((stage, index) => {
        const look = LOOK[stage.state];
        const dim = stage.state === 'pending' || stage.state === 'locked';
        return (
          <li key={stage.id} className="stage-rail-step" style={{ color: dim ? 'var(--fg-dim)' : 'var(--fg)' }}>
            {index > 0 ? <span className="stage-rail-join" aria-hidden>→</span> : null}
            <StatusMark kind={look.mark} hue={look.hue} />
            <span>
              {stage.id}
              {stage.note ? <span className="text-micro" style={{ display: 'block', color: 'var(--fg-muted)' }}>{stage.note}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
