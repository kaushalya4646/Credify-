import { useEffect } from "react";

// Closes a table row's "⋯" action menu on a click anywhere outside it, like the
// header dropdowns do. Mark the "⋯" button and the menu itself with data-row-menu
// (the button too, so pressing it toggles instead of closing and reopening).
// setOpen is the menu state's setter; it's called with null to close.
export function useDismissRowMenu(isOpen, setOpen) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleMouseDown(e) {
      if (!e.target.closest?.("[data-row-menu]")) setOpen(null);
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isOpen, setOpen]);
}
