import { dismissToast, useToasts } from "../toast";
import { XIcon } from "../icons";

export function ToastHost() {
  const toasts = useToasts();
  if (!toasts.length) return null;
  return (
    <div className="toast-host" aria-live="polite" aria-atomic="false">
      {toasts.map((item) => (
        <div className={`toast ${item.tone === "error" ? "toast--error" : ""}`} key={item.id} role="status">
          <span className="toast__message">{item.message}</span>
          {item.action ? (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                item.action?.run();
                dismissToast(item.id);
              }}
            >
              {item.action.label}
            </button>
          ) : null}
          <button type="button" className="toast__close" onClick={() => dismissToast(item.id)} aria-label="Dismiss">
            <XIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
