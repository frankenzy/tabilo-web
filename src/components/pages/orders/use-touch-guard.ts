import { useLayoutEffect, useRef, type SyntheticEvent } from 'react';

const GUARD_MS = 300;

/**
 * Spec 062, R9 : quand la liste bouge, un toucher parti juste avant viserait une autre carte.
 * Le clavier et un glissement déjà commencé ne sont pas concernés.
 */
export function useTouchGuard(order: string) {
  const previous = useRef('');
  const until = useRef(0);
  useLayoutEffect(() => {
    if (previous.current && previous.current !== order) until.current = performance.now() + GUARD_MS;
    previous.current = order;
  }, [order]);

  const block = (event: SyntheticEvent) => {
    const fromKeyboard = event.type === 'click' && event.nativeEvent instanceof MouseEvent && event.nativeEvent.detail === 0;
    if (fromKeyboard || performance.now() >= until.current) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { onPointerDownCapture: block, onClickCapture: block, onDoubleClickCapture: block };
}
