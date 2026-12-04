import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBottomSheetDrag } from "../hooks/useBottomSheetDrag";

const CONTROL_SELECTOR = "input, select, textarea";
const DEFAULT_VALIDATION_MESSAGE = "Completa i campi obbligatori e correggi i valori evidenziati.";

function focusWithoutScroll(element) {
  if (!element?.focus) return;
  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
}

export default function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  sheetClassName = "",
  contentClassName = "",
  ariaLabel,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const activeFieldRef = useRef(null);
  const validationAttemptedRef = useRef(false);
  const [validation, setValidation] = useState({ open: false, message: "" });
  const validationMessage = validation.open === open ? validation.message : "";

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const revealInSheet = useCallback((element) => {
    const content = contentRef.current;
    if (!content || !element || !content.contains(element)) return;

    const elementRect = element.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    const viewport = window.visualViewport;
    const visibleTop = Math.max(contentRect.top, viewport?.offsetTop || 0) + 12;
    const visibleBottom = Math.min(
      contentRect.bottom,
      viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
    ) - 16;

    if (elementRect.bottom > visibleBottom) {
      content.scrollTop += elementRect.bottom - visibleBottom;
    } else if (elementRect.top < visibleTop) {
      content.scrollTop -= visibleTop - elementRect.top;
    }
  }, []);

  const findInvalidElements = (includeAllNativeInvalid = false) => {
    const panel = panelRef.current;
    if (!panel) return [];

    const invalidElements = new Map();
    const addInvalidElement = (element) => {
      const control = element.matches?.(CONTROL_SELECTOR)
        ? element
        : element.querySelector?.(CONTROL_SELECTOR);
      const target = control || element;
      const message = element.dataset?.modalMessage || control?.dataset?.modalMessage || "";
      const existing = invalidElements.get(target);

      if (existing) {
        if (!existing.message && message) existing.message = message;
        return;
      }

      invalidElements.set(target, { element, control, target, message });
    };

    [...panel.querySelectorAll(CONTROL_SELECTOR)].forEach(
      (control) => {
        const hasValidationRule = control.required
          || ["min", "max", "step", "pattern"].some((attribute) => control.hasAttribute(attribute))
          || ["email", "url"].includes(control.type)
          || control.validity?.customError
          || includeAllNativeInvalid;
        const isInvalid = hasValidationRule
          && control.willValidate
          && !control.disabled
          && control.getClientRects().length > 0
          && control.validity?.valid === false;
        if (isInvalid) addInvalidElement(control);
      },
    );

    [...panel.querySelectorAll('[data-modal-invalid="true"]')].filter(
      (element) => element.getClientRects().length > 0,
    ).forEach(addInvalidElement);

    return [...invalidElements.values()];
  };

  const clearInvalidHighlights = useCallback(() => {
    panelRef.current?.querySelectorAll('[aria-invalid="true"]').forEach((element) => {
      element.removeAttribute("aria-invalid");
    });
  }, []);

  const resetValidation = () => {
    validationAttemptedRef.current = false;
    clearInvalidHighlights();
    setValidation({ open, message: "" });
  };

  const showValidationErrors = (invalidElements, focusFirst = false) => {
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    validationAttemptedRef.current = true;
    clearInvalidHighlights();
    invalidElements.forEach(({ target }) => target.setAttribute("aria-invalid", "true"));

    const message = invalidElements[0].message || DEFAULT_VALIDATION_MESSAGE;
    setValidation({ open: true, message });

    if (focusFirst) {
      const firstInvalid = invalidElements[0];
      const focusTarget = firstInvalid.control || firstInvalid.target;
      if (focusTarget.matches?.(`${CONTROL_SELECTOR}, button`)) {
        window.setTimeout(() => {
          if (!focusTarget.isConnected) return;
          focusWithoutScroll(focusTarget);
          revealInSheet(focusTarget);
        }, 0);
      }
    }
  };

  const refreshValidationAfterInteraction = () => {
    if (!validationAttemptedRef.current) return;
    const panel = panelRef.current;

    window.requestAnimationFrame(() => {
      if (!validationAttemptedRef.current) return;
      if (!panel || panelRef.current !== panel) {
        resetValidation();
        return;
      }
      showValidationErrors(findInvalidElements());
    });
  };

  const closeModal = useCallback(() => {
    validationAttemptedRef.current = false;
    setValidation({ open: false, message: "" });
    clearInvalidHighlights();
    onCloseRef.current?.();
  }, [clearInvalidHighlights]);
  const dragHandleProps = useBottomSheetDrag(panelRef, closeModal);

  const handleActionCapture = (event) => {
    const button = event.target.closest?.("button");
    if (!button) return;
    if (button.disabled) return;

    const isPrimaryAction = button.classList.contains("btn-shine")
      || button.hasAttribute("data-modal-submit")
      || Boolean(button.form && button.type === "submit");
    if (!isPrimaryAction) {
      refreshValidationAfterInteraction();
      return;
    }

    const invalidElements = findInvalidElements();
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    showValidationErrors(invalidElements, true);
  };

  const handleSubmitCapture = (event) => {
    const invalidElements = findInvalidElements();
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    showValidationErrors(invalidElements, true);
  };

  const handleInvalidCapture = (event) => {
    event.preventDefault();
    const invalidElements = findInvalidElements(true);
    if (invalidElements.length) {
      showValidationErrors(invalidElements, true);
      return;
    }
    const control = event.target;
    showValidationErrors([{ element: control, control, target: control, message: control.dataset?.modalMessage }], true);
  };

  useEffect(() => {
    if (!open) return undefined;

    const body = document.body;
    const root = document.documentElement;
    const scrollY = window.scrollY;
    const previousBodyStyles = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    };
    const previousRootOverflow = root.style.overflow;
    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    const isMobile = window.matchMedia("(max-width: 639px)").matches;

    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    root.style.overflow = "hidden";

    const focusables = () => [...(panel?.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
    ) || [])].filter((element) => element.getClientRects().length > 0);

    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      const explicitFocus = panel.querySelector("[autofocus]");
      const firstTextField = focusables().find((element) => /^(INPUT|TEXTAREA)$/.test(element.tagName));

      if (isMobile) {
        const autoFocusedElement = panel.contains(document.activeElement)
          ? document.activeElement
          : null;
        if (autoFocusedElement?.matches(CONTROL_SELECTOR)) autoFocusedElement.blur();
        focusWithoutScroll(panel);
      } else {
        focusWithoutScroll(explicitFocus || firstTextField || panel);
      }
    }, 50);

    const handleFocusIn = (event) => {
      if (!panel?.contains(event.target) || !event.target.matches?.(CONTROL_SELECTOR)) return;
      activeFieldRef.current = event.target;
      if (isMobile) {
        window.setTimeout(() => revealInSheet(event.target), 120);
      }
    };

    const handleFocusOut = (event) => {
      if (event.target === activeFieldRef.current) activeFieldRef.current = null;
    };

    let viewportFrame = 0;
    const handleVisualViewportChange = () => {
      const activeField = activeFieldRef.current;
      if (!isMobile || !activeField || !panel?.contains(activeField)) return;
      window.cancelAnimationFrame(viewportFrame);
      viewportFrame = window.requestAnimationFrame(() => revealInSheet(activeField));
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeModal();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusables();
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    panel?.addEventListener("focusin", handleFocusIn);
    panel?.addEventListener("focusout", handleFocusOut);
    document.addEventListener("keydown", handleKeyDown);
    window.visualViewport?.addEventListener("resize", handleVisualViewportChange);
    window.visualViewport?.addEventListener("scroll", handleVisualViewportChange);

    return () => {
      window.clearTimeout(focusTimer);
      window.cancelAnimationFrame(viewportFrame);
      panel?.removeEventListener("focusin", handleFocusIn);
      panel?.removeEventListener("focusout", handleFocusOut);
      document.removeEventListener("keydown", handleKeyDown);
      window.visualViewport?.removeEventListener("resize", handleVisualViewportChange);
      window.visualViewport?.removeEventListener("scroll", handleVisualViewportChange);
      Object.entries(previousBodyStyles).forEach(([key, value]) => {
        body.style[key] = value;
      });
      root.style.overflow = previousRootOverflow;
      window.requestAnimationFrame(() => {
        window.scrollTo(0, scrollY);
        if (previousFocus?.isConnected) focusWithoutScroll(previousFocus);
      });
    };
  }, [open, closeModal, revealInSheet]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        className="modal-backdrop fixed inset-0 z-100 bg-black/65 backdrop-blur-sm"
        style={{ animation: "fadeIn .2s both" }}
        aria-hidden="true"
      />
      <div
        className="modal-viewport fixed inset-0 z-101 flex items-end justify-center sm:items-center sm:p-3"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}
        role="presentation"
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-label={ariaLabel || (!title ? "Finestra di dialogo" : undefined)}
          tabIndex={-1}
          className={`modal-sheet relative glass-strong w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} rounded-t-3xl sm:rounded-2xl flex flex-col outline-none ${sheetClassName}`}
          style={{ animation: "sheetIn .32s cubic-bezier(.22,1,.36,1) both" }}
          onClickCapture={handleActionCapture}
          onSubmitCapture={handleSubmitCapture}
          onInvalidCapture={handleInvalidCapture}
          onChangeCapture={refreshValidationAfterInteraction}
          onInputCapture={refreshValidationAfterInteraction}
        >
          <button
            type="button"
            className="modal-drag-handle sm:hidden pt-2.5 pb-1 flex justify-center shrink-0"
            aria-label="Trascina verso il basso per chiudere"
            {...dragHandleProps}
          >
            <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
          </button>
          <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 shrink-0 border-b-0 sm:border-b border-white/6">
            <h3 id={titleId} className="font-display text-base sm:text-lg text-white truncate">{title}</h3>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Chiudi"
              className="modal-close-button w-11 h-11 shrink-0 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 transition-all hover:rotate-90"
            >
              ✕
            </button>
          </div>
          <div
            ref={contentRef}
            className={`modal-sheet-content px-5 sm:px-6 py-4 sm:py-5 overflow-y-auto overscroll-contain flex-1 min-h-0 ${contentClassName}`}
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {validationMessage && (
              <p className="modal-validation-message mb-4 rounded-xl border border-rose-200 px-3 py-2.5 text-sm text-rose-200" role="alert" aria-live="assertive">
                {validationMessage}
              </p>
            )}
            {children}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
