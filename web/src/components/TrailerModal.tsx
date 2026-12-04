import { useRef } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../dialog";
import { XIcon } from "../icons";

interface Props {
  open: boolean;
  title: string;
  trailerKey: string | null;
  onClose: () => void;
}

export function TrailerModal({ open, title, trailerKey, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const visible = open && Boolean(trailerKey);

  useDialogFocus(visible, dialogRef, null, onClose);

  if (!visible) return null;

  return createPortal(
    <div className="modal-backdrop modal-backdrop--dark" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="modal trailer-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${title} trailer`}
        tabIndex={-1}
      >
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
    </div>,
    document.body,
  );
}
