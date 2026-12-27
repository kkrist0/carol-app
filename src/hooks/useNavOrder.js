import { useEffect, useMemo, useRef, useState } from "react";
import { NAV } from "../components/layout/nav";

/** Ordine del menu, riordinabile tenendo premuta una voce: puntatore sul computer, dita sul telefono. */
export function useNavOrder({ data, update, menuOpen }) {
  const [draggedNavId, setDraggedNavId] = useState(null);
  const [desktopNavDropTarget, setDesktopNavDropTarget] = useState(null);
  const [mobileDropTarget, setMobileDropTarget] = useState(null);
  const mobileNavGridRef = useRef(null);
  const desktopNavDragRef = useRef(null);
  const suppressDesktopNavClickRef = useRef(false);
  const desktopNavClickResetRef = useRef(null);
  const mobileTouchDragRef = useRef(null);
  const mobileNavReorderRef = useRef(null);
  const suppressMobileNavClickRef = useRef(false);
  const mobileNavClickResetRef = useRef(null);

  const orderedNav = useMemo(() => {
    const saved = (data?.settings?.navOrder || []).filter((id) =>
      NAV.some((n) => n.id === id)
    );
    const missing = NAV.filter((n) => !saved.includes(n.id)).map((n) => n.id);
    return [...saved, ...missing]
      .map((id) => NAV.find((n) => n.id === id))
      .filter(Boolean);
  }, [data]);

  const saveNavOrder = (next) => {
    update((d) => {
      if (!d.settings) d.settings = {};
      d.settings.navOrder = next;
      return d;
    });
  };

  const swapNavItems = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const ids = orderedNav.map((n) => n.id);
    const sourceIndex = ids.indexOf(sourceId);
    const targetIndex = ids.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const next = [...ids];
    [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];

    saveNavOrder(next);
    setDraggedNavId(null);
    setDesktopNavDropTarget(null);
    setMobileDropTarget(null);
  };

  const startDesktopNavDrag = (event, sourceId) => {
    if (!event.isPrimary || event.pointerType === "touch" || event.button !== 0) return;

    const drag = {
      sourceId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      targetId: null,
      timer: null,
    };
    desktopNavDragRef.current = drag;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.timer = window.setTimeout(() => {
      if (desktopNavDragRef.current !== drag) return;
      drag.active = true;
      setDraggedNavId(sourceId);
    }, 300);
  };

  const handleDesktopNavPointerMove = (event) => {
    const drag = desktopNavDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 10) {
        window.clearTimeout(drag.timer);
        desktopNavDragRef.current = null;
      }
      return;
    }

    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest?.("[data-desktop-nav-id]");
    const targetId = target?.dataset.desktopNavId;
    drag.targetId = targetId && targetId !== drag.sourceId ? targetId : null;
    setDesktopNavDropTarget((current) => current === drag.targetId ? current : drag.targetId);
  };

  const finishDesktopNavDrag = (event, cancelled = false) => {
    const drag = desktopNavDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    window.clearTimeout(drag.timer);
    desktopNavDragRef.current = null;
    if (!drag.active) return;

    if (!cancelled && drag.targetId) swapNavItems(drag.sourceId, drag.targetId);
    setDraggedNavId(null);
    setDesktopNavDropTarget(null);
    suppressDesktopNavClickRef.current = true;
    window.clearTimeout(desktopNavClickResetRef.current);
    desktopNavClickResetRef.current = window.setTimeout(() => {
      suppressDesktopNavClickRef.current = false;
    }, 250);
  };

  useEffect(() => {
    mobileNavReorderRef.current = swapNavItems;
  });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const grid = mobileNavGridRef.current;
    if (!grid) return undefined;

    const resetClickSuppression = () => {
      suppressMobileNavClickRef.current = true;
      window.clearTimeout(mobileNavClickResetRef.current);
      mobileNavClickResetRef.current = window.setTimeout(() => {
        suppressMobileNavClickRef.current = false;
      }, 250);
    };

    const cancelTouchDrag = () => {
      const drag = mobileTouchDragRef.current;
      if (drag?.timer) window.clearTimeout(drag.timer);
      mobileTouchDragRef.current = null;
      if (drag?.active) {
        resetClickSuppression();
        setDraggedNavId(null);
        setMobileDropTarget(null);
      }
    };

    const handleTouchStart = (event) => {
      if (event.touches.length !== 1) {
        cancelTouchDrag();
        return;
      }

      const item = event.target.closest?.("[data-mobile-nav-id]");
      if (!item || !grid.contains(item)) return;

      const touch = event.touches[0];
      const drag = {
        sourceId: item.dataset.mobileNavId,
        startX: touch.clientX,
        startY: touch.clientY,
        active: false,
        targetId: null,
        timer: null,
      };
      mobileTouchDragRef.current = drag;
      drag.timer = window.setTimeout(() => {
        if (mobileTouchDragRef.current !== drag) return;
        drag.active = true;
        suppressMobileNavClickRef.current = true;
        setDraggedNavId(drag.sourceId);
      }, 300);
    };

    const handleTouchMove = (event) => {
      const drag = mobileTouchDragRef.current;
      if (!drag || event.touches.length !== 1) {
        cancelTouchDrag();
        return;
      }

      const touch = event.touches[0];
      if (!drag.active) {
        if (Math.hypot(touch.clientX - drag.startX, touch.clientY - drag.startY) > 10) {
          window.clearTimeout(drag.timer);
          mobileTouchDragRef.current = null;
          resetClickSuppression();
        }
        return;
      }

      event.preventDefault();
      const gridRect = grid.getBoundingClientRect();
      if (
        touch.clientX < gridRect.left
        || touch.clientX > gridRect.right
        || touch.clientY < gridRect.top
        || touch.clientY > gridRect.bottom
      ) {
        drag.targetId = null;
        setMobileDropTarget(null);
        return;
      }

      const element = document.elementFromPoint(touch.clientX, touch.clientY);
      let target = element?.closest?.("[data-mobile-nav-id]");
      if (target?.dataset.mobileNavId === drag.sourceId) {
        drag.targetId = null;
        setMobileDropTarget(null);
        return;
      }

      if (!target || !grid.contains(target)) {
        let nearestDistance = Infinity;
        for (const candidate of grid.querySelectorAll("[data-mobile-nav-id]")) {
          if (candidate.dataset.mobileNavId === drag.sourceId) continue;
          const rect = candidate.getBoundingClientRect();
          const distanceX = Math.max(rect.left - touch.clientX, 0, touch.clientX - rect.right);
          const distanceY = Math.max(rect.top - touch.clientY, 0, touch.clientY - rect.bottom);
          const distance = distanceX ** 2 + distanceY ** 2;
          if (distance < nearestDistance) {
            nearestDistance = distance;
            target = candidate;
          }
        }
      }

      if (!target) return;
      const targetId = target.dataset.mobileNavId;
      drag.targetId = targetId;
      setMobileDropTarget((current) => (
        current?.navId === targetId && current.position === "swap"
          ? current
          : { navId: targetId, position: "swap" }
      ));
    };

    const handleTouchEnd = (event) => {
      const drag = mobileTouchDragRef.current;
      if (!drag) return;
      window.clearTimeout(drag.timer);
      mobileTouchDragRef.current = null;
      if (!drag.active) return;

      event.preventDefault();
      if (drag.targetId) {
        mobileNavReorderRef.current?.(drag.sourceId, drag.targetId);
      }
      setDraggedNavId(null);
      setMobileDropTarget(null);
      resetClickSuppression();
    };

    grid.addEventListener("touchstart", handleTouchStart, { passive: true });
    grid.addEventListener("touchmove", handleTouchMove, { passive: false });
    grid.addEventListener("touchend", handleTouchEnd, { passive: false });
    grid.addEventListener("touchcancel", cancelTouchDrag, { passive: true });

    return () => {
      grid.removeEventListener("touchstart", handleTouchStart);
      grid.removeEventListener("touchmove", handleTouchMove);
      grid.removeEventListener("touchend", handleTouchEnd);
      grid.removeEventListener("touchcancel", cancelTouchDrag);
      cancelTouchDrag();
    };
  }, [menuOpen]);

  useEffect(() => () => {
    window.clearTimeout(mobileNavClickResetRef.current);
    window.clearTimeout(desktopNavClickResetRef.current);
  }, []);

  /* Il clic che chiude un trascinamento non deve aprire la sezione: true se va ignorato. */
  const swallowDesktopClick = (event) => {
    if (!suppressDesktopNavClickRef.current) return false;
    event.preventDefault();
    event.stopPropagation();
    suppressDesktopNavClickRef.current = false;
    window.clearTimeout(desktopNavClickResetRef.current);
    return true;
  };

  const swallowMobileClick = (event) => {
    if (!suppressMobileNavClickRef.current) return false;
    event.preventDefault();
    event.stopPropagation();
    suppressMobileNavClickRef.current = false;
    window.clearTimeout(mobileNavClickResetRef.current);
    return true;
  };

  return {
    orderedNav,
    draggedNavId,
    desktop: {
      dropTarget: desktopNavDropTarget,
      swallowClick: swallowDesktopClick,
      start: startDesktopNavDrag,
      move: handleDesktopNavPointerMove,
      finish: finishDesktopNavDrag,
    },
    mobile: {
      dropTarget: mobileDropTarget,
      swallowClick: swallowMobileClick,
    },
    mobileGridRef: mobileNavGridRef,
  };
}
