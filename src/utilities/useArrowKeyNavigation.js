import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

function isEditableTarget(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")
  );
}

// Navigates to prevHref/nextHref when the left/right arrow key is pressed.
export function useArrowKeyNavigation({ prevHref, nextHref, state, disabled = false }) {
  const navigate = useNavigate();
  const latest = useRef({ prevHref, nextHref, state, disabled });
  latest.current = { prevHref, nextHref, state, disabled };

  useEffect(() => {
    function handleKeyDown(event) {
      const { prevHref, nextHref, state, disabled } = latest.current;
      if (
        disabled ||
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditableTarget(event.target)
      ) return;

      const href =
        event.key === "ArrowLeft" ? prevHref : event.key === "ArrowRight" ? nextHref : null;
      if (!href) return;
      event.preventDefault();
      navigate(href, { state });
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate]);
}
