'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';

export function Springy({ className, children }: { className: string; children: ReactNode }) {
  const grabbedAt = useRef<{ x: number; y: number } | null>(null);

  function grab(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.transition = 'none';
    grabbedAt.current = { x: event.clientX, y: event.clientY };
  }

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (!grabbedAt.current) return;
    event.currentTarget.style.translate = `${event.clientX - grabbedAt.current.x}px ${event.clientY - grabbedAt.current.y}px`;
  }

  function springBack(event: PointerEvent<HTMLDivElement>) {
    grabbedAt.current = null;
    event.currentTarget.style.transition = '';
    event.currentTarget.style.translate = '';
  }

  return (
    <div
      onPointerDown={grab}
      onPointerMove={follow}
      onLostPointerCapture={springBack}
      className={`cursor-grab touch-pan-y transition-[translate] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] select-none active:cursor-grabbing ${className}`}
    >
      {children}
    </div>
  );
}
