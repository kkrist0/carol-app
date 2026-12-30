import { useEffect, useRef } from "react";

/**
 * Trascinando un elemento fisso scorre `scrollerRef`. Gli elementi fissi stanno fuori dal riquadro che scorre:
 * senza questo il gesto passa al documento, e iOS solleva tutta la pagina lasciando scoperto lo sfondo.
 */
export function useDragScroll(scrollerRef) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    let finger = null, y = 0, time = 0, speed = 0, frame = 0;

    const stop = () => cancelAnimationFrame(frame);
    // su iOS un tocco qui non ferma l'inerzia del riquadro, che si sommerebbe al trascinamento: bloccarlo la spegne
    const lock = (on) => { if (scrollerRef.current) scrollerRef.current.style.overflowY = on ? "hidden" : ""; };
    const own = (event) => [...event.changedTouches].find((touch) => touch.identifier === finger);
    const onStart = (event) => {
      finger = event.changedTouches[0].identifier;
      y = event.changedTouches[0].clientY;
      time = event.timeStamp;
      speed = 0;
      lock(true);
    };
    const onMove = (event) => {
      event.preventDefault();
      const touch = own(event);
      if (!touch) return;
      const next = touch.clientY;
      speed = (y - next) / Math.max(1, event.timeStamp - time); // px al millisecondo
      scrollerRef.current?.scrollBy(0, y - next);
      y = next;
      time = event.timeStamp;
    };
    // lasciando in corsa la pagina prosegue e rallenta, come lo scorrimento normale
    const onEnd = (event) => {
      if (!own(event)) return;
      finger = null;
      lock(false);
      if (event.type === "touchcancel" || event.timeStamp - time > 60) return;
      let last = performance.now();
      const glide = (now) => {
        const elapsed = now - last;
        last = now;
        scrollerRef.current?.scrollBy(0, speed * elapsed);
        speed *= 0.997 ** elapsed;
        if (Math.abs(speed) > 0.05) frame = requestAnimationFrame(glide);
      };
      frame = requestAnimationFrame(glide);
    };

    // un tocco ovunque ferma la corsa
    document.addEventListener("touchstart", stop, { passive: true });
    element.addEventListener("touchstart", onStart, { passive: true });
    element.addEventListener("touchmove", onMove, { passive: false });
    element.addEventListener("touchend", onEnd);
    element.addEventListener("touchcancel", onEnd);
    return () => {
      stop();
      lock(false);
      document.removeEventListener("touchstart", stop);
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
      element.removeEventListener("touchcancel", onEnd);
    };
  }, [scrollerRef]);

  return ref;
}
