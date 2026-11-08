import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, write } from "./api";
import { useAccount } from "./accounts";
import { createPreferenceWriter } from "./preference-sync";
type Preferences = {
  theme: "dark" | "light";
  mode: "executive" | "terminal";
  timezone: string;
};
const defaults: Preferences = {
  theme: "dark",
  mode: "executive",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};
const Context = createContext<{
  value: Preferences;
  set: (value: Partial<Preferences>) => void;
  syncError: boolean;
}>({ value: defaults, set() {}, syncError: false });
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user, epoch } = useAccount();
  return <AccountPreferences key={`${user?.username ?? 'guest'}:${epoch}`} owner={user?.username}>{children}</AccountPreferences>;
}
function AccountPreferences({children, owner}: {children:ReactNode; owner?:string}) {
  const storageKey = owner ? `atlas-preferences:${owner}` : 'atlas-preferences';
  const dirtyKey = `${storageKey}:pending`;

  const [value, setValue] = useState<Preferences>(() => {
    try {
      return {
        ...defaults,
        ...JSON.parse(localStorage.getItem(storageKey) ?? "{}"),
      };
    } catch {
      return defaults;
    }
  });
  const current = useRef(value),
    revision = useRef(0);
  const [syncError, setSyncError] = useState(false);
  const enqueue = useRef(
    createPreferenceWriter<Preferences>((p) => write("/account/preferences", "PUT", {...p, owner})),
  );
  const alive = useRef(true);
  const dirty = useRef(localStorage.getItem(dirtyKey) === 'true');
  const flush = () => {
    if (!owner || !dirty.current) return;
    const rev = revision.current;
    void enqueue.current(current.current).then(() => {
      if (!alive.current || rev !== revision.current) return;
      dirty.current = false;
      localStorage.removeItem(dirtyKey);
      setSyncError(false);
    }).catch(() => {if (alive.current) setSyncError(true);});
  };
  useEffect(() => {
    alive.current = true;
    if (!owner) return () => {alive.current = false;};
    let active = true;
    if (dirty.current) flush();
    else api<Partial<Preferences>>('/account/preferences').then(p => {
      if (active && revision.current === 0 && !dirty.current && Object.keys(p).length) {
        current.current = {...current.current, ...p};
        setValue(current.current);
      }
    }).catch(() => {if (active) setSyncError(true);});
    const retry = () => {
      if (dirty.current) flush();
      else if (active) api<Partial<Preferences>>('/account/preferences').then(p => {
        if (active && !dirty.current) {
          current.current = {...current.current, ...p}; setValue(current.current); setSyncError(false);
        }
      }).catch(() => {});
    };
    window.addEventListener('online', retry);
    const timer = window.setInterval(() => {if (dirty.current) flush();}, 30000);
    return () => {active = false; alive.current = false; clearInterval(timer); window.removeEventListener('online', retry);};
  }, [owner]);
  useEffect(() => {
    document.documentElement.dataset.theme = value.theme;
    document.documentElement.dataset.mode = value.mode;
    localStorage.setItem(storageKey, JSON.stringify(value));
  }, [value]);
  const set = (update: Partial<Preferences>) => {
    revision.current++;
    const next = { ...current.current, ...update };
    current.current = next;
    setValue(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    if (owner) {
      dirty.current = true;
      localStorage.setItem(dirtyKey, 'true');
      flush();
    }
  };
  return (
    <Context.Provider value={{ value, set, syncError }}>
      {children}
    </Context.Provider>
  );
}
export const usePreferences = () => useContext(Context);
export function formatTime(
  value: string | null | undefined,
  timezone: string,
  short = false,
): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    month: "short",
    day: "2-digit",
    ...(short ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(date);
}
