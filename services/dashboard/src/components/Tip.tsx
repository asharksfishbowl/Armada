/**
 * A tooltip that explains a control without replacing its visible label.
 *
 * Shown on hover and on keyboard focus. The text is also the accessible description, so a
 * screen reader hears the same explanation.
 */

import { useId, useRef, type ReactNode } from 'react';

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
  const bubble = useRef<HTMLSpanElement | null>(null);

  const keepOnScreen = () => {
    requestAnimationFrame(() => {
      const node = bubble.current;
      if (!node) return;
      node.style.left = '';
      node.style.right = '';
      const margin = 8;
      const box = node.getBoundingClientRect();
      if (box.width === 0) return;
      let shift = 0;
      if (box.right > window.innerWidth - margin) shift -= box.right - (window.innerWidth - margin);
      if (box.left + shift < margin) shift += margin - (box.left + shift);
      if (shift !== 0) node.style.left = `${shift}px`;
    });
  };

  return (
    <span
      className={side === 'right' ? 'tip tip-right' : 'tip'}
      onMouseEnter={keepOnScreen}
      onFocusCapture={keepOnScreen}
    >
      <span className="tip-anchor" aria-describedby={id}>
        {children}
      </span>
      <span className="tip-bubble" role="tooltip" id={id} ref={bubble}>
        {text}
      </span>
    </span>
  );
}
