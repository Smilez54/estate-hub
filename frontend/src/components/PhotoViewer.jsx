import { useCallback, useEffect } from "react";
import { ChevronIcon, CloseIcon } from "./Icons";

/** Full-screen photo viewer: arrow keys to move, Esc to close. */
export default function PhotoViewer({ photos, index, onChange, onClose, title }) {
  const count = photos.length;
  const go = useCallback((step) => onChange((index + step + count) % count), [index, count, onChange]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [go, onClose]);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`Photos of ${title}`}>
      <div className="viewer__top">
        <span>
          {index + 1} / {count}
        </span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close photos">
          <CloseIcon />
        </button>
      </div>

      <div className="viewer__stage">
        {count > 1 && (
          <button type="button" className="icon-button viewer__nav" onClick={() => go(-1)} aria-label="Previous photo">
            <ChevronIcon direction="left" />
          </button>
        )}
        <img src={photos[index]} alt={`${title}, photo ${index + 1} of ${count}`} />
        {count > 1 && (
          <button type="button" className="icon-button viewer__nav" onClick={() => go(1)} aria-label="Next photo">
            <ChevronIcon />
          </button>
        )}
      </div>

      {count > 1 && (
        <div className="viewer__strip">
          {photos.map((src, i) => (
            <button
              key={`${i}-${src}`}
              type="button"
              className={i === index ? "is-active" : ""}
              onClick={() => onChange(i)}
              aria-label={`Show photo ${i + 1}`}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
