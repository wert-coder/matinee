import { useRef } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../dialog";
import { ExternalIcon, PlayIcon, XIcon } from "../icons";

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
        <div className="trailer-modal__panel">
          <span className="trailer-modal__play" aria-hidden="true">
            <PlayIcon size={30} />
          </span>
          <p className="trailer-modal__copy">
            This trailer opens on YouTube in a new tab. Matinee does not load YouTube or send
            anything to it until you choose to watch.
          </p>
          <a
            className="btn btn--primary"
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailerKey ?? "")}`}
            target="_blank"
            rel="noreferrer"
          >
            Watch trailer on YouTube <ExternalIcon size={16} />
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
