import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { api } from "./api";
import { hasPendingDrafts } from "./note-drafts";
type User = { username: string };
type AccountContext = {
  user: User | null;
  checking: boolean;
  epoch: number;
  openLogin: () => void;
  refresh: () => Promise<void>;
  registerFlush: (flush: (() => Promise<void>) | null) => void;
  logout: (everywhere?: boolean) => Promise<void>;
  busy: boolean;
  error: string;
};
const Account = createContext<AccountContext | null>(null);
const CHANNEL = "cio-account-change";
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [checking, setChecking] = useState(true),
    [epoch, setEpoch] = useState(0),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const mutating = useRef(false);
  const current = useRef<User | null>(null),
    generation = useRef(0),
    flush = useRef<(() => Promise<void>) | null>(null),
    channel = useRef<BroadcastChannel | null>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const assign = useCallback((next: User | null) => {
    if (current.current?.username !== next?.username) {
      setEpoch((v) => v + 1);
      flush.current = null;
    }
    current.current = next;
    setUser(next);
  }, []);
  const refresh = useCallback(async () => {
    if (mutating.current) return;
    const g = ++generation.current;
    try {
      const value = await api<{ user: User | null }>("/auth/session", {
        cache: "no-store",
      });
      if (g === generation.current) {
        assign(value.user);
        setError("");
      }
    } catch {
      if (g === generation.current)
        setError("Account service is unavailable. Please try again.");
    } finally {
      if (g === generation.current) setChecking(false);
    }
  }, [assign]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasPendingDrafts()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    void refresh();
    const focus = () => void refresh();
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) {
        ++generation.current;
        assign(null);
        setChecking(true);
        void refresh();
      }
    };
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", focus);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel(CHANNEL);
      channel.current.onmessage = () => {
        ++generation.current;
        assign(null);
        setChecking(true);
        void refresh();
      };
    }
    return () => {
      ++generation.current;
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("beforeunload", warn);
    };
  }, [refresh, assign]);
  useEffect(() => {
    const d = dialog.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  const registerFlush = useCallback((fn: (() => Promise<void>) | null) => {
    flush.current = fn;
  }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setError("");
    const form = event.currentTarget,
      data = new FormData(form);
    ++generation.current;
    try {
      const result = await api<{ user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: data.get("username"),
          password: data.get("password"),
        }),
      });
      ++generation.current;
      assign(result.user);
      setChecking(false);
      form.reset();
      setOpen(false);
      channel.current?.postMessage("changed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to log in.");
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }
  async function logout(everywhere = false) {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setError("");
    try {
      try {
        await flush.current?.();
      } catch (e) {
        if (
          !window.confirm(
            "Your latest edits could not be saved. Log out anyway? The unsaved draft stays only in this tab’s memory.",
          )
        )
          throw e;
      }
      ++generation.current;
      await api(everywhere ? "/auth/logout-all" : "/auth/logout", { method: "POST", body: "{}" });
      ++generation.current;
      assign(null);
      setChecking(false);
      channel.current?.postMessage("changed");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to log out. Please retry.",
      );
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }
  return (
    <Account.Provider
      value={{
        user,
        checking,
        epoch,
        openLogin: () => {
          setError("");
          setOpen(true);
        },
        refresh,
        registerFlush,
        logout,
        busy,
        error,
      }}
    >
      {children}
      <dialog
        ref={dialog}
        className="account-dialog"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setOpen(false);
        }}
        onClose={() => setOpen(false)}
      >
        {open && (
          <form onSubmit={login}>
            <div className="account-dialog-heading">
              <h2>Log in</h2>
              <button
                type="button"
                aria-label="Close login"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
            <p>Your notes are private to your account.</p>
            <label htmlFor="account-username">Username</label>
            <input
              id="account-username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={60}
              required
              autoFocus
            />
            <label htmlFor="account-password">Password</label>
            <input
              id="account-password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={256}
              required
            />
            {error && (
              <p className="account-error" role="alert">
                {error}
              </p>
            )}
            <button className="account-primary" type="submit" disabled={busy}>
              {busy ? "Logging in…" : "Log in"}
            </button>
            <small>
              You’ll stay signed in on this browser until you log out or its
              saved session is cleared.
            </small>
          </form>
        )}
      </dialog>
    </Account.Provider>
  );
}
export function useAccount() {
  const value = useContext(Account);
  if (!value) throw Error("Missing account provider");
  return value;
}
export function AccountMenu() {
  const { user, checking, openLogin, logout, busy, error } = useAccount();
  return (
    <div className="account-menu">
      {user ? (
        <details>
          <summary aria-label="Your profile">{user.username}</summary>
          <div className="account-popover">
            <strong>{user.username}</strong>
            <small>Private notes account</small>
            <button disabled={busy} onClick={() => void logout()}>
              {busy ? "Saving & logging out…" : "Log out"}
            </button>
            <button disabled={busy} onClick={() => {
              if (window.confirm("Log out of this account on every browser and device?")) void logout(true);
            }}>Log out all devices</button>
            {error && (
              <p role="alert" className="account-error">
                {error}
              </p>
            )}
          </div>
        </details>
      ) : (
        <button
          className="account-login"
          onClick={openLogin}
          disabled={checking}
        >
          {checking ? "Account…" : "Log in"}
        </button>
      )}
      {!user && error && (
        <span className="account-service-error" role="status">
          {error}
        </span>
      )}
    </div>
  );
}
