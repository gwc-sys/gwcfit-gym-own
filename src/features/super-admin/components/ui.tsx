import { useState, type ReactNode } from "react";
import { Check, Clipboard, Mail, X } from "lucide-react";

export function Badge({ value }: { value: string }) {
  return <span className={`badge ${value}`}>{value.replaceAll("_", " ")}</span>;
}

export function Notice({
  message,
  tone = "success",
  onDismiss,
}: {
  message: string;
  tone?: "success" | "error" | "info";
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const resolvedTone = message.startsWith("Error:") ? "error" : tone;
  return (
    <div className={`notice ${resolvedTone}`} role={resolvedTone === "error" ? "alert" : "status"}>
      <span>{message}</span>
      {onDismiss ? (
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Dismiss message" onClick={onDismiss}>
          <X size={15} />
        </button>
      ) : null}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  icon,
  tone = "accent",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: ReactNode;
  tone?: "accent" | "green" | "blue" | "amber" | "red";
}) {
  return (
    <article className="metric-card">
      <span className={`metric-icon ${tone === "accent" ? "" : tone}`}>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        {sub ? <div className="metric-sub">{sub}</div> : null}
      </div>
    </article>
  );
}

export function Modal({
  title,
  subtitle,
  wide,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="btn btn-icon" aria-label="Close modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon}
      <strong>{title}</strong>
      <span>{description}</span>
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}

export function CopyCodeBox({
  code,
  recipientEmail,
  gymName,
  onDone,
}: {
  code: string;
  recipientEmail?: string | null;
  gymName?: string | null;
  onDone?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const mailSubject = `Your PulseFit gym owner invitation${gymName ? ` — ${gymName}` : ""}`;
  const mailBody = `Hello,\n\nYour PulseFit gym owner invitation is ready.\n\nInvitation code:\n${code}\n\nOpen the PulseFit app, choose "Sign up with invitation", and paste this code to create your gym workspace.\n\n— PulseFit Platform Team`;

  return (
    <div className="code-box">
      <div>
        <strong>One-time invitation code</strong>
        <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
          Copy and share this code now. For security, the backend only returns raw invitation tokens once.
        </p>
      </div>
      <div className="code-value" data-testid="invitation-token">
        {code}
      </div>
      <div className="actions-row">
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          {copied ? <Check size={15} /> : <Clipboard size={15} />}
          {copied ? "Copied!" : "Copy code"}
        </button>
        {recipientEmail ? (
          <a
            className="btn"
            href={`mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`}
          >
            <Mail size={15} /> Email invitation
          </a>
        ) : null}
        {onDone ? (
          <button type="button" className="btn btn-ghost" onClick={onDone}>
            Dismiss
          </button>
        ) : null}
      </div>
    </div>
  );
}
