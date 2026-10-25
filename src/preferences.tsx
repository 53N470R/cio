import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, write } from "./api";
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
  const [value, setValue] = useState<Preferences>(() => {
    try {
      return {
        ...defaults,
        ...JSON.parse(localStorage.getItem("atlas-preferences") ?? "{}"),
      };
    } catch {
      return defaults;
    }
  });
  const current = useRef(value),
    revision = useRef(0);
  const [syncError, setSyncError] = useState(false);
  const enqueue = useRef(
    createPreferenceWriter<Preferences>((p) => write("/preferences", "PUT", p)),
  );
  useEffect(() => {
    let active = true;
    api<Partial<Preferences>>("/preferences")
      .then((p) => {
        if (active && revision.current === 0 && Object.keys(p).length) {
          current.current = { ...current.current, ...p };
          setValue(current.current);
        }
      })
      .catch(() => setSyncError(true));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = value.theme;
    document.documentElement.dataset.mode = value.mode;
    localStorage.setItem("atlas-preferences", JSON.stringify(value));
  }, [value]);
  const set = (update: Partial<Preferences>) => {
    revision.current++;
    const next = { ...current.current, ...update };
    current.current = next;
    setValue(next);
    void enqueue
      .current(next)
      .then(() => setSyncError(false))
      .catch(() => setSyncError(true));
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
