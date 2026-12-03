import { useCallback, useEffect, useRef } from "react";

export function useBottomSheetDrag(sheetRef, onDismiss) {
  const onDismissRef = useRef(onDismiss);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handlePointerDown = useCallback((event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    window.clearTimeout(timerRef.current);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      offset: 0,
      velocity: 0,
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (sheetRef.current) {
      sheetRef.current.style.animation = "none";
      sheetRef.current.style.transition = "none";
      sheetRef.current.style.transform = "translateY(0px)";
    }
  }, [sheetRef]);

  const handlePointerMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const now = performance.now();
    const offset = Math.max(0, event.clientY - drag.startY);
    drag.velocity = (event.clientY - drag.lastY) / Math.max(1, now - drag.lastTime);
    drag.lastY = event.clientY;
    drag.lastTime = now;
    drag.offset = offset;
    drag.moved ||= offset > 6;
    if (offset > 0) event.preventDefault();
    if (sheetRef.current) sheetRef.current.style.transform = `translateY(${offset}px)`;
  }, [sheetRef]);

  const finishPointerGesture = useCallback((event, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (drag.moved) {
      suppressClickRef.current = true;
      window.requestAnimationFrame(() => { suppressClickRef.current = false; });
    }

    const shouldClose = !cancelled && (drag.offset >= 120 || (drag.offset >= 32 && drag.velocity > 0.55));
    if (sheetRef.current) {
      sheetRef.current.style.transition = "transform 180ms cubic-bezier(.22,1,.36,1)";
      sheetRef.current.style.transform = shouldClose ? "translateY(100%)" : "translateY(0px)";
    }

    if (shouldClose) {
      timerRef.current = window.setTimeout(() => onDismissRef.current?.(), 180);
    } else {
      timerRef.current = window.setTimeout(() => {
        if (sheetRef.current) sheetRef.current.style.transition = "";
      }, 200);
    }
  }, [sheetRef]);

  const handleClick = useCallback((event) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onDismissRef.current?.();
  }, []);

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: finishPointerGesture,
    onPointerCancel: (event) => finishPointerGesture(event, true),
    onClick: handleClick,
  };
}
