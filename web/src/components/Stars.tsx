import { useState } from "react";

interface StarsProps {
  value?: number;
  onChange?: (value: number) => void;
  size?: "sm" | "md" | "lg";
  readOnly?: boolean;
  label?: string;
}

const starPath =
  "M12 2.8l2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.2-.9z";

export function Stars({ value = 0, onChange, size = "md", readOnly = false, label = "Rate this film" }: StarsProps) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  if (readOnly) {
    return (
      <span className={`stars stars--${size} is-static`} role="img" aria-label={`Rated ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star key={star} filled={star <= Math.round(value)} />
        ))}
      </span>
    );
  }

  return (
    <div
      className={`stars stars--${size}`}
      role="group"
      aria-label={label}
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className={`stars__button ${star <= shown ? "is-on" : ""} ${hover ? "is-preview" : ""}`}
          aria-label={
            value === star
              ? `Clear your ${star}-star rating`
              : `Rate ${star} out of 5`
          }
          aria-pressed={value === star}
          title={value === star ? "Click again to clear" : `${star} / 5`}
          onMouseEnter={() => setHover(star)}
          onFocus={() => setHover(star)}
          onBlur={() => setHover(0)}
          onClick={(event) => {
            event.stopPropagation();
            onChange?.(value === star ? 0 : star);
          }}
        >
          <Star filled={star <= shown} />
        </button>
      ))}
    </div>
  );
}

function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="stars__icon">
      <path
        d={starPath}
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
    </svg>
  );
}
