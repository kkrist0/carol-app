import { useEffect, useRef } from "react";

/**
 * Trascinando un elemento fisso scorre `scrollerRef`. Gli elementi fissi stanno fuori dal riquadro che scorre:
 * senza questo il gesto passa al documento, e iOS solleva tutta la pagina lasciando scoperto lo sfondo.
 */
export function useDragScroll(scrollerRef) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    let y = 0, time = 0, speed = 0, frame = 0;

    const stop = () => cancelAnimationFrame(frame);
    const onStart = (event) => {
      y = event.touches[0].clientY;
      time = event.timeStamp;
      speed = 0;
    };
    const onMove = (event) => {
      event.preventDefault();
      const next = event.touches[0].clientY;
      speed = (y - next) / Math.max(1, event.timeStamp - time); // px al millisecondo
      scrollerRef.current?.scrollBy(0, y - next);
      y = next;
      time = event.timeStamp;
    };
    // lasciando in corsa la pagina prosegue e rallenta, come lo scorrimento normale
    const onEnd = (event) => {
      if (event.timeStamp - time > 60) return;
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
    return () => {
      stop();
      document.removeEventListener("touchstart", stop);
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
    };
  }, [scrollerRef]);

  return ref;
}
