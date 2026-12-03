import { useEffect } from "react";
import { XIcon } from "../icons";

interface Props {
  open: boolean;
  title: string;
  trailerKey: string | null;
  onClose: () => void;
}

export function TrailerModal({ open, title, trailerKey, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open || !trailerKey) return null;

  return (
    <div className="modal-backdrop modal-backdrop--dark" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal trailer-modal" role="dialog" aria-modal="true" aria-label={`${title} trailer`}>
        <div className="trailer-modal__head">
          <p>
            <span className="eyebrow">Trailer</span>
            {title}
          </p>
          <button type="button" className="icon-button icon-button--overlay" onClick={onClose} aria-label="Close trailer">
            <XIcon size={20} />
          </button>
        </div>
        <div className="trailer-modal__frame">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&rel=0`}
            title={`${title} trailer`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  );
}
