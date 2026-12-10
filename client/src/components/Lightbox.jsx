import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

// One picture shown large over the page. Closes on a click anywhere (the backdrop,
// the picture or the ✕ button) and on Escape. Rendered at the end of <body>, so a
// parent's overflow or position can't clip it.
export default function Lightbox({ src, alt, onClose }) {
  const closeRef = useRef(null);
  // The latest onClose, so the effect below runs once per opening.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    // Capture on window runs before anything else, so Escape closes only this (not a
    // dialog underneath it).
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      opener?.focus?.();
    };
  }, []);

  // Clicks stop here: React passes events from a portal up through its parents,
  // and a dialog underneath shouldn't see them.
  const close = (e) => {
    e.stopPropagation();
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      data-testid="lightbox"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
      onClick={close}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={close}
        aria-label="Close"
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-xl text-white hover:bg-white/20"
      >
        ✕
      </button>
      {/* Shown large even when the picture itself is small (a fixed width, at most
          90% of the screen's width, 80% of its height or 40rem); object-contain keeps
          a picture that isn't square undistorted. */}
      <img
        src={src}
        alt={alt}
        className="w-[min(90vw,80vh,40rem)] max-h-[80vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
      />
    </div>,
    document.body
  );
}
