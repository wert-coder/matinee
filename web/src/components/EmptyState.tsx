import type { ReactNode } from "react";

interface Props {
  eyebrow?: string;
  title: string;
  body: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ eyebrow, title, body, action, icon }: Props) {
  return (
    <div className="empty-state">
      {icon ? <div className="empty-state__icon">{icon}</div> : null}
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2>{title}</h2>
      <p>{body}</p>
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  );
}
