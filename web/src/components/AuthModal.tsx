import { useEffect, useRef, useState } from "react";
import { XIcon, UserIcon, LogOutIcon } from "../icons";
import { signIn, signOut, signUp, useTaste } from "../store";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: Props) {
  const taste = useTaste();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") await signUp(email.trim(), password);
      else await signIn(email.trim(), password);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await signOut();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal account-modal" role="dialog" aria-modal="true" aria-label={taste.user ? "Your account" : "Save your taste"}>
        <button type="button" className="modal__close icon-button" onClick={onClose} aria-label="Close">
          <XIcon size={20} />
        </button>

        {taste.user ? (
          <div className="account">
            <div className="account__avatar" aria-hidden="true">
              {taste.user.email.slice(0, 1).toUpperCase()}
            </div>
            <p className="eyebrow">Signed in</p>
            <h2>Your taste is synced.</h2>
            <p className="account__email">{taste.user.email}</p>
            <p className="account__copy">
              Your ratings and watchlist are saved through Cloudflare D1, so they follow you to
              another browser.
            </p>
            <div className="account__stat">
              <span>{Object.keys(taste.ratings).length}</span> films rated
              <span className="account__dot" />
              <span>{taste.watchlist.length}</span> saved
            </div>
            <button type="button" className="btn btn--secondary btn--wide" onClick={() => void logout()} disabled={busy}>
              <LogOutIcon size={17} /> {busy ? "Signing out…" : "Sign out"}
            </button>
          </div>
        ) : (
          <div className="account">
            <div className="account__avatar account__avatar--guest" aria-hidden="true">
              <UserIcon size={24} />
            </div>
            <p className="eyebrow">Optional</p>
            <h2>Keep your taste.</h2>
            <p className="account__copy">
              Guest mode works forever in this browser. An account simply carries your ratings and
              watchlist to another device.
            </p>

            <div className="segmented" role="tablist" aria-label="Account access">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                className={mode === "signup" ? "is-active" : ""}
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
              >
                Create account
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={mode === "login" ? "is-active" : ""}
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
              >
                Sign in
              </button>
            </div>

            <form className="account__form" onSubmit={(event) => void submit(event)}>
              <label>
                <span>Email</span>
                <input
                  ref={inputRef}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                  minLength={8}
                  required
                />
              </label>
              {error ? <p className="form-error" role="alert">{error}</p> : null}
              <button type="submit" className="btn btn--primary btn--wide" disabled={busy}>
                {busy ? "Just a moment…" : mode === "signup" ? "Create account" : "Sign in"}
              </button>
            </form>

            <button type="button" className="account__guest" onClick={onClose}>
              Continue as guest
            </button>
            <p className="account__fine">
              No email verification, no marketing, no tracking. We only store your email, a password
              hash, and the films you choose.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
