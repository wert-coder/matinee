import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../dialog";
import { DownloadIcon, XIcon, UserIcon, LogOutIcon } from "../icons";
import {
  deleteAccount,
  downloadExport,
  signIn,
  signOut,
  signUp,
  useTaste,
} from "../store";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: Props) {
  const taste = useTaste();
  const user = taste.user;
  const signedIn = Boolean(user) && !taste.authExpired;
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const deleteInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(open, dialogRef, inputRef, onClose);

  useEffect(() => {
    setError(null);
    if (!open) {
      // Do not leave a previous user's credentials in a mounted dialog.
      setEmail("");
      setPassword("");
      setDeleting(false);
      setDeletePassword("");
      return;
    }
    if (taste.authExpired) {
      setMode("login");
      if (taste.user) setEmail(taste.user.email);
    }
    // Only the open/expired transition should reset the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taste.authExpired]);

  useEffect(() => {
    if (!deleting) return;
    const timer = window.setTimeout(() => deleteInputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [deleting]);

  function onTabKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = mode === "signup" ? "login" : "signup";
    setMode(next);
    setError(null);
    window.requestAnimationFrame(() => document.getElementById(`account-tab-${next}`)?.focus());
  }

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
    setError(null);
    try {
      await signOut();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't delete your account.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="modal account-modal"
        role="dialog"
        aria-modal="true"
        aria-label={taste.authExpired ? "Sign in again" : taste.user ? "Your account" : "Save your taste"}
        tabIndex={-1}
      >
        <button type="button" className="modal__close icon-button" onClick={onClose} aria-label="Close">
          <XIcon size={20} />
        </button>

        {signedIn && user ? (
          <div className="account">
            <div className="account__avatar" aria-hidden="true">
              {user.email.slice(0, 1).toUpperCase()}
            </div>
            <p className="eyebrow">Signed in</p>
            <h2>
              {taste.syncError
                ? "Your taste is waiting to sync."
                : taste.saving || taste.outbox.length
                  ? "Saving your taste…"
                  : "Your taste is synced."}
            </h2>
            <p className="account__email">{user.email}</p>
            <p className="account__copy">
              Your ratings and watchlist are saved through Cloudflare D1, so they follow you to
              another browser.
            </p>
            <p className={taste.syncError ? "form-error" : "account__copy"} role="status">
              {taste.syncError ??
                (taste.saving || taste.outbox.length
                  ? "Changes are queued and will sync automatically."
                  : "All changes are synced.")}
            </p>
            <div className="account__stat">
              <span>{Object.keys(taste.ratings).length}</span> films rated
              <span className="account__dot" />
              <span>{taste.watchlist.length}</span> saved
            </div>

            {error && !deleting ? <p className="form-error" role="alert">{error}</p> : null}

            {deleting ? (
              <form className="account__form account__danger-zone" onSubmit={(event) => void remove(event)}>
                <p className="account__danger-title">Delete this account?</p>
                <p className="account__copy">
                  This permanently removes your account, ratings, and watchlist. It cannot be undone.
                </p>
                <label>
                  <span>Confirm with your password</span>
                  <input
                    ref={deleteInputRef}
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    required
                  />
                </label>
                {error ? <p className="form-error" role="alert">{error}</p> : null}
                <div className="account__confirm">
                  <button
                    type="button"
                    className="btn btn--secondary btn--small"
                    onClick={() => {
                      setDeleting(false);
                      setDeletePassword("");
                      setError(null);
                    }}
                    disabled={busy}
                  >
                    Keep account
                  </button>
                  <button type="submit" className="btn btn--danger btn--small" disabled={busy}>
                    {busy ? "Deleting…" : "Delete forever"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="account__actions">
                  <button type="button" className="btn btn--secondary btn--wide" onClick={downloadExport}>
                    <DownloadIcon size={17} /> Download my data
                  </button>
                  <button type="button" className="btn btn--secondary btn--wide" onClick={() => void logout()} disabled={busy}>
                    <LogOutIcon size={17} /> {busy ? "Signing out…" : "Sign out"}
                  </button>
                </div>
                <button
                  type="button"
                  className="account__danger"
                  onClick={() => {
                    setDeleting(true);
                    setError(null);
                  }}
                >
                  Delete account…
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="account">
            <div
              className={`account__avatar ${taste.authExpired ? "" : "account__avatar--guest"}`}
              aria-hidden="true"
            >
              {taste.authExpired && taste.user
                ? taste.user.email.slice(0, 1).toUpperCase()
                : <UserIcon size={24} />}
            </div>
            <p className="eyebrow">{taste.authExpired ? "Session expired" : "Optional"}</p>
            <h2>{taste.authExpired ? "Sign in again." : "Keep your taste."}</h2>
            <p className="account__copy">
              {taste.authExpired
                ? "Your ratings and watchlist are still saved on this device. Sign back in to sync the changes waiting here."
                : "Guest mode works forever in this browser. An account simply carries your ratings and watchlist to another device."}
            </p>

            <div className="segmented" role="tablist" aria-label="Account access" onKeyDown={onTabKey}>
              <button
                type="button"
                role="tab"
                id="account-tab-signup"
                aria-controls="account-panel"
                aria-selected={mode === "signup"}
                tabIndex={mode === "signup" ? 0 : -1}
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
                id="account-tab-login"
                aria-controls="account-panel"
                aria-selected={mode === "login"}
                tabIndex={mode === "login" ? 0 : -1}
                className={mode === "login" ? "is-active" : ""}
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
              >
                Sign in
              </button>
            </div>

            <form
              className="account__form"
              id="account-panel"
              role="tabpanel"
              aria-labelledby={`account-tab-${mode}`}
              onSubmit={(event) => void submit(event)}
            >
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

            {taste.authExpired ? (
              <button type="button" className="account__guest" onClick={() => void logout()} disabled={busy}>
                Sign out and discard pending changes
              </button>
            ) : (
              <button type="button" className="account__guest" onClick={onClose}>
                Continue as guest
              </button>
            )}
            <p className="account__fine">
              No email verification, no marketing, no tracking. We only store your email, a password
              hash, and the films you choose.
            </p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
