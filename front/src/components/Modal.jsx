import { useEffect } from "react";

const ICONS = { success: "✓", error: "!", info: "…" };

export default function Modal({ open, tone = "success", title, message, details = [], onClose, size = "normal", children }) {
  useEffect(() => {
    if (!open) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`modal ${tone} ${size === "wide" ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-icon" aria-hidden="true">
          {ICONS[tone] || ICONS.info}
        </div>
        <h2 id="modal-title">{title}</h2>
        {message && <p className="muted">{message}</p>}

        {details.length > 0 && (
          <dl className="modal-details">
            {details.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {children}

        <button className="primary" type="button" onClick={onClose} autoFocus>
          Fechar
        </button>
      </div>
    </div>
  );
}
