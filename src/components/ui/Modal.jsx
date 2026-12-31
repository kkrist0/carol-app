import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBottomSheetDrag } from "../../hooks/useBottomSheetDrag";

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

// finestre aperte, l'ultima è quella in primo piano: la pagina si blocca con la prima e si ripristina
// con l'ultima chiusa, in qualunque ordine si chiudano
const openModals = [];
let unlockPage = null;

// il tasto o gesto Indietro chiude la finestra in primo piano: finché ce n'è una, in cronologia c'è una voce in più.
// La voce copia lo stato della pagina, quindi tornare indietro non cambia pagina.
export const MODAL_HISTORY_KEY = "__carolModal";
const dismissers = new Map();
let ignoraPop = false;
const pushEntry = () => window.history.pushState({ ...window.history.state, [MODAL_HISTORY_KEY]: true }, "");

window.addEventListener("popstate", () => {
  const top = openModals.at(-1);
  if (ignoraPop) {
    ignoraPop = false;
    if (top) pushEntry();
    return;
  }
  if (!top) return;
  // se la finestra non si chiude, o ne restano altre sotto, la voce serve ancora
  if (dismissers.get(top)?.() === false || openModals.length > 1) pushEntry();
});

function lockPage(modal) {
  if (!window.history.state?.[MODAL_HISTORY_KEY]) pushEntry();
  if (openModals.push(modal) === 1) {
    const body = document.body;
    const root = document.documentElement;
    const scrollY = window.scrollY;
    const bodyStyles = ["overflow", "position", "top", "left", "right", "width"].map((key) => [key, body.style[key]]);
    const rootOverflow = root.style.overflow;
    Object.assign(body.style, { overflow: "hidden", position: "fixed", top: `-${scrollY}px`, left: "0", right: "0", width: "100%" });
    root.style.overflow = "hidden";
    unlockPage = () => {
      bodyStyles.forEach(([key, value]) => { body.style[key] = value; });
      root.style.overflow = rootOverflow;
      window.requestAnimationFrame(() => window.scrollTo(0, scrollY));
    };
  }
  return () => {
    openModals.splice(openModals.indexOf(modal), 1);
    dismissers.delete(modal);
    if (openModals.length) return;
    unlockPage();
    // dopo un attimo: se una finestra ne apre subito un'altra, la voce resta dov'è
    window.setTimeout(() => {
      if (openModals.length || !window.history.state?.[MODAL_HISTORY_KEY]) return;
      ignoraPop = true;
      window.history.back();
    }, 0);
  };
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
  focusOnMobile,
  giaSalvato, // le scelte valgono subito: chiudendo non si perde niente
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const activeFieldRef = useRef(null);
  const validationAttemptedRef = useRef(false);
  // con più moduli nella stessa finestra si controlla solo quello che si sta inviando
  const formRef = useRef(null);
  // un modulo toccato non si butta per sbaglio: la prima volta si avvisa
  const dirtyRef = useRef(false);
  const warnedRef = useRef(false);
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

  const findInvalidElements = (form, includeAllNativeInvalid = false) => {
    const panel = panelRef.current;
    if (!panel) return [];
    formRef.current = form;
    const scope = form || panel;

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

    [...scope.querySelectorAll(CONTROL_SELECTOR)].forEach(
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

    [...scope.querySelectorAll('[data-modal-invalid="true"]')].filter(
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

  const showValidationErrors = (invalidElements) => {
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    validationAttemptedRef.current = true;
    clearInvalidHighlights();
    invalidElements.forEach(({ target }) => target.setAttribute("aria-invalid", "true"));

    const [primo] = invalidElements;
    // il nome del primo campo da sistemare: "compila i campi" da solo non dice quali
    const nome = primo.control?.labels?.[0]?.textContent.trim() || primo.control?.getAttribute("aria-label");
    const message = primo.message || (nome ? `Completa o correggi «${nome}».` : DEFAULT_VALIDATION_MESSAGE);
    setValidation({ open: true, message });
  };

  const markDirty = () => {
    dirtyRef.current = true;
    if (warnedRef.current) {
      warnedRef.current = false;
      setValidation({ open, message: "" });
    }
    refreshValidationAfterInteraction();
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
      const form = formRef.current;
      showValidationErrors(form && !form.isConnected ? [] : findInvalidElements(form));
    });
  };

  const closeModal = useCallback(() => {
    validationAttemptedRef.current = false;
    setValidation({ open: false, message: "" });
    clearInvalidHighlights();
    return onCloseRef.current?.();
  }, [clearInvalidHighlights]);
  const chiudibile = Boolean(onClose);
  // Esc, tocco fuori, trascinamento e Indietro: chiusure che possono capitare per sbaglio.
  // La X e "Annulla" chiudono sempre.
  const dismiss = useCallback(() => {
    if (!onCloseRef.current) return false;
    if (dirtyRef.current && !giaSalvato && !warnedRef.current) {
      warnedRef.current = true;
      setValidation({ open: true, message: "Hai modifiche non salvate: ripeti per chiudere senza salvare." });
      return false;
    }
    // `onClose` che restituisce false: la finestra resta (per esempio ha chiuso solo una foto)
    return closeModal() !== false;
  }, [closeModal, giaSalvato]);
  const dragHandleProps = useBottomSheetDrag(panelRef, dismiss);

  const handleActionCapture = (event) => {
    const button = event.target.closest?.("button");
    if (!button) return;
    if (button.disabled) return;

    // data-modal-check: controlla i campi come il tasto principale, ma Invio non lo preme
    const isPrimaryAction = button.matches("[data-modal-submit], [data-modal-check]")
      || Boolean(button.form && button.type === "submit");
    if (!isPrimaryAction) {
      refreshValidationAfterInteraction();
      return;
    }

    const invalidElements = findInvalidElements(button.form);
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    showValidationErrors(invalidElements);
    invalidElements[0].control?.focus();
  };

  const handleSubmitCapture = (event) => {
    const invalidElements = findInvalidElements(event.target);
    if (!invalidElements.length) {
      resetValidation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    showValidationErrors(invalidElements);
    invalidElements[0].control?.focus();
  };

  const handleInvalidCapture = (event) => {
    event.preventDefault();
    const invalidElements = findInvalidElements(event.target.form, true);
    if (invalidElements.length) {
      showValidationErrors(invalidElements);
      return;
    }
    const control = event.target;
    showValidationErrors([{ element: control, control, target: control, message: control.dataset?.modalMessage }]);
  };

  useEffect(() => {
    if (!open) return undefined;

    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    const isMobile = window.matchMedia("(max-width: 639px)").matches;

    const releasePage = lockPage(panel);
    dismissers.set(panel, dismiss);
    dirtyRef.current = false;
    warnedRef.current = false;

    const focusables = () => [...(panel?.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
    ) || [])].filter((element) => element.getClientRects().length > 0);

    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      const explicitFocus = panel.querySelector("[autofocus], [data-autofocus]");
      const firstTextField = focusables().find((element) => /^(INPUT|TEXTAREA)$/.test(element.tagName));

      if (isMobile && !focusOnMobile) {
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
      if (openModals.at(-1) !== panel) return;
      if (event.key === "Escape") {
        // Esc già usato da un menu dentro la finestra
        if (!event.defaultPrevented) dismiss();
        return;
      }
      if (event.key === "Enter" && !event.defaultPrevented && !event.isComposing && event.target.matches?.("input:not([type=checkbox], [type=radio], [type=file])") && !event.target.form) {
        event.preventDefault();
        panel.querySelector("[data-modal-submit]")?.click();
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
      releasePage();
      setValidation({ open: false, message: "" });
      window.requestAnimationFrame(() => {
        if (previousFocus?.isConnected) focusWithoutScroll(previousFocus);
      });
    };
  }, [open, dismiss, revealInSheet, focusOnMobile]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        className="modal-backdrop fixed inset-0 z-100 bg-black/60 backdrop-blur-sm"
        style={{ animation: "fadeIn .2s both" }}
        aria-hidden="true"
      />
      <div
        className="modal-viewport fixed inset-0 z-101 flex items-end justify-center sm:items-center sm:p-3"
        onClick={(event) => {
          if (event.target === event.currentTarget) dismiss();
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
          onChangeCapture={markDirty}
          onInputCapture={markDirty}
        >
          {/* sul telefono tutta la testata si trascina in basso, non solo la lineetta */}
          <div className="sheet-drag-zone shrink-0" {...dragHandleProps}>
          {chiudibile && (
            <div className="modal-drag-handle sm:hidden pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-edge" />
            </div>
          )}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 pt-3 sm:pt-6 pb-3 shrink-0 border-b-0 sm:border-b border-line">
            <h2 id={titleId} className="font-display text-lg text-ink truncate">{title}</h2>
            {chiudibile && (
              <button
                type="button"
                onClick={closeModal}
                aria-label="Chiudi"
                className="modal-close-button grid w-11 h-11 shrink-0 place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
          </div>
          <div
            ref={contentRef}
            className={`modal-sheet-content px-4 sm:px-6 py-4 sm:py-6 overflow-y-auto overscroll-contain flex-1 min-h-0 ${contentClassName}`}
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {validationMessage && (
              <p className="modal-validation-message mb-4 rounded-xl border px-3 py-3 text-sm" role="alert" aria-live="assertive">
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
