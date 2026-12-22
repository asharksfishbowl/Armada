/**
 * A tooltip that explains a control without replacing its visible label.
 *
 * Shown on hover and on keyboard focus. The text is also the accessible description, so a
 * screen reader hears the same explanation.
 */

import { useId, type ReactNode } from 'react';

export function Tip({
  text,
  children,
  side = 'bottom',
}: {
  text: string;
  children: ReactNode;
  side?: 'bottom' | 'right';
}) {
  const id = useId();
  return (
    <span className={side === 'right' ? 'tip tip-right' : 'tip'}>
      <span className="tip-anchor" aria-describedby={id}>
        {children}
      </span>
      <span className="tip-bubble" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}
