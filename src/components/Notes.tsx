import { useCallback, useEffect, useRef, useState } from "react";
import { Move } from "lucide-react";
import { api, ApiError } from "../api";
import { useAccount } from "../accounts";
import {
  hasPendingDrafts,
  forgetDraft,
  pendingDraft,
  pendingDrafts,
  rememberDraft,
} from "../note-drafts";
type Summary = {
  id: string;
  title: string;
  version: number;
  updatedAt: string;
};
type Note = Summary & { owner: string; content: string };
type Draft = { title: string; content: string };
// Legacy anonymous browser notes have no known owner. Never import them into an account.
export function Notes() {
  const { user, checking, epoch, openLogin } = useAccount();
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const [position, setPosition] = useState({right:16,bottom:80});
  const currentPosition = useRef(position);
  const drag = useRef<{id:number;x:number;y:number;right:number;bottom:number}|null>(null);
  const place = useCallback((next:{right:number;bottom:number},save=false) => {
    const rect=panel.current?.getBoundingClientRect();
    const bounded={
      right:Math.max(8,Math.min(next.right,window.innerWidth-(rect?.width??320)-8)),
      bottom:Math.max(8,Math.min(next.bottom,window.innerHeight-(rect?.height??44)-8)),
    };
    currentPosition.current=bounded;
    setPosition(previous=>previous.right===bounded.right&&previous.bottom===bounded.bottom?previous:bounded);
    if(save)try{localStorage.setItem('cio-notes-position-v1',JSON.stringify(bounded));}catch{/* Browser storage is optional. */}
  },[]);
  useEffect(()=>{
    try{const saved=JSON.parse(localStorage.getItem('cio-notes-position-v1')??'null');
      if(saved&&Number.isFinite(saved.right)&&Number.isFinite(saved.bottom))place(saved);
      else place(currentPosition.current);
    }catch{place(currentPosition.current);}
    const fit=()=>place(currentPosition.current);
    window.addEventListener('resize',fit);
    const observer=new ResizeObserver(fit);
    if(panel.current)observer.observe(panel.current);
    return()=>{window.removeEventListener('resize',fit);observer.disconnect();};
  },[place]);
  return (
    <aside
      className={`shared-notes${expanded ? " notes-expanded" : ""}`}
      aria-label="Private notes"
      ref={panel}
      style={{right:position.right,bottom:position.bottom}}
    >
      <button
        type="button"
        className="notes-move-handle"
        aria-label="Move notes"
        title="Drag to move notes. Arrow keys move; Home resets."
        onPointerDown={event=>{
          if(event.button!==0)return;
          event.preventDefault();event.currentTarget.focus();
          drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,...currentPosition.current};
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event=>{
          const start=drag.current;if(!start||start.id!==event.pointerId)return;
          place({right:start.right-(event.clientX-start.x),bottom:start.bottom-(event.clientY-start.y)});
        }}
        onPointerUp={event=>{
          if(drag.current?.id!==event.pointerId)return;
          drag.current=null;place(currentPosition.current,true);
          if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={()=>{drag.current=null;place(currentPosition.current,true);}}
        onLostPointerCapture={()=>{drag.current=null;}}
        onKeyDown={event=>{
          const step=event.shiftKey?40:12;
          const movement:{[key:string]:{right:number;bottom:number}}={ArrowLeft:{right:step,bottom:0},ArrowRight:{right:-step,bottom:0},ArrowUp:{right:0,bottom:step},ArrowDown:{right:0,bottom:-step}};
          if(event.key==='Home'){event.preventDefault();place({right:16,bottom:80},true);return;}
          const delta=movement[event.key];if(!delta)return;event.preventDefault();
          place({right:currentPosition.current.right+delta.right,bottom:currentPosition.current.bottom+delta.bottom},true);
        }}
      ><Move size={13} aria-hidden="true" />Move</button>
      <details>
        <summary>
          Notes {user && <span className="notes-owner">· {user.username}</span>}
        </summary>
        <div className="notes-toolbar">
          <span>Private notebook</span>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Minimize notebook" : "Expand notebook"}
          >
            {expanded ? "Minimize" : "Expand"}
          </button>
        </div>
        {user ? (
          <Notebook key={`${user.username}:${epoch}`} owner={user.username} />
        ) : (
          <div className="notes-empty">
            <p>
              {checking
                ? "Checking your account…"
                : "Log in to save your own titled notes across every section."}
            </p>
            {hasPendingDrafts() && (
              <p>
                An unsaved draft remains in this tab. Log back into its account
                before closing.
              </p>
            )}
            <button disabled={checking} onClick={openLogin}>
              Log in
            </button>
          </div>
        )}
      </details>
    </aside>
  );
}
function Notebook({ owner }: { owner: string }) {
  const { registerFlush, refresh, busy } = useAccount();
  const [items, setItems] = useState<Summary[]>([]),
    [selected, setSelected] = useState(""),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  const flush = useRef<(() => Promise<void>) | null>(null),
    mounted = useRef(true);
  const editorFlush = useCallback((fn: (() => Promise<void>) | null) => {
    flush.current = fn;
  }, []);
  useEffect(() => {
    mounted.current = true;
    registerFlush(async () => {
      await flush.current?.();
    });
    const controller = new AbortController();
    api<{ owner: string; items: Summary[] }>("/notes", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((value) => {
        if (value.owner !== owner)
          throw Error("Your account changed. Reload your notes.");
        if (!mounted.current) return;
        const drafts = pendingDrafts(owner).filter(
          (d) => !value.items.some((n) => n.id === d.id),
        );
        const merged = [...drafts, ...value.items];
        setItems(merged);
        setSelected(merged[0]?.id ?? "");
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e instanceof ApiError && e.status === 401) void refresh();
        }
      })
      .finally(() => {
        if (mounted.current) setLoading(false);
      });
    return () => {
      mounted.current = false;
      controller.abort();
      registerFlush(null);
    };
  }, [owner, registerFlush, refresh]);
  const saved = useCallback((note: Note) => {
    if (mounted.current)
      setItems((values) => {
        const summary = {
          id: note.id,
          title: note.title,
          version: note.version,
          updatedAt: note.updatedAt,
        };
        return values.some((v) => v.id === note.id)
          ? values.map((v) => (v.id === note.id ? summary : v))
          : [summary, ...values];
      });
  }, []);
  async function select(id: string) {
    try {
      await flush.current?.();
      if (mounted.current) {
        setError("");
        setSelected(id);
      }
    } catch {
      setError("Save your current note before changing pages.");
    }
  }
  async function create() {
    try {
      await flush.current?.();
      if (!mounted.current) return;
      const note = {
        id: crypto.randomUUID(),
        title: "Untitled note",
        version: 0,
        updatedAt: new Date().toISOString(),
      };
      setItems((values) => [note, ...values]);
      setSelected(note.id);
      setError("");
    } catch {
      setError("Save your current note before creating another.");
    }
  }
  const selectedNote = items.find((v) => v.id === selected);
  return (
    <div className="notebook">
      <div className="note-pages">
        <div className="note-pages-heading">
          <strong>
            Pages <small>{items.length}/100</small>
          </strong>
          <button
            onClick={() => void create()}
            disabled={busy || loading || items.length >= 100}
          >
            + New note
          </button>
        </div>
        <input
          className="notes-search"
          aria-label="Find a note by title"
          placeholder="Find a title…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <nav aria-label="Note pages">
          {items
            .filter((v) => v.title.toLowerCase().includes(query.toLowerCase()))
            .map((v) => (
              <button
                key={v.id}
                aria-pressed={v.id === selected}
                disabled={busy}
                onClick={() => void select(v.id)}
                title={v.title}
              >
                {v.title}
              </button>
            ))}
        </nav>
      </div>
      <div className="note-page">
        {error && (
          <p className="account-error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p className="notes-empty">Loading your notes…</p>
        ) : selectedNote ? (
          <NoteEditor
            key={selectedNote.id}
            owner={owner}
            summary={selectedNote}
            register={editorFlush}
            saved={saved}
            removed={(id) => {
              setItems((v) => v.filter((n) => n.id !== id));
              setSelected("");
            }}
          />
        ) : (
          <div className="notes-empty">
            <p>
              {items.length
                ? "Choose a page to open."
                : "Your notebook is empty."}
            </p>
            <button disabled={busy || !!error} onClick={() => void create()}>
              Create a note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
function NoteEditor({
  owner,
  summary,
  register,
  saved,
  removed,
}: {
  owner: string;
  summary: Summary;
  register: (fn: (() => Promise<void>) | null) => void;
  saved: (n: Note) => void;
  removed: (id: string) => void;
}) {
  const { refresh, busy } = useAccount();
  const restored = pendingDraft(owner, summary.id);
  const [draft, setDraft] = useState<Draft>(
      restored
        ? { title: restored.title, content: restored.content }
        : { title: summary.title, content: "" },
    ),
    [ready, setReady] = useState(summary.version === 0),
    [status, setStatus] = useState(
      summary.version === 0 ? "Unsaved" : "Loading…",
    ),
    [error, setError] = useState(""),
    [blocked, setBlocked] = useState(false),
    [deleting, setDeleting] = useState(false);
  const current = useRef(draft),
    baseline = useRef<Draft | null>(null),
    version = useRef(summary.version),
    isReady = useRef(summary.version === 0),
    conflict = useRef(false),
    live = useRef(true),
    pending = useRef<Promise<void> | null>(null),
    controllers = useRef(new Set<AbortController>());
  const dirty = () =>
    !baseline.current ||
    current.current.title !== baseline.current.title ||
    current.current.content !== baseline.current.content;
  const load = useCallback(async () => {
    const controller = new AbortController();
    controllers.current.add(controller);
    isReady.current = false;
    setReady(false);
    setError("");
    setStatus("Loading…");
    try {
      const row = await api<Note>("/notes/" + summary.id, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (row.owner !== owner) throw Error("Your account changed.");
      if (!live.current) return;
      const recovery = pendingDraft(owner, summary.id),
        base = { title: row.title, content: row.content },
        next = recovery
          ? { title: recovery.title, content: recovery.content }
          : base;
      current.current = next;
      baseline.current = base;
      version.current = row.version;
      conflict.current = !!recovery && recovery.version !== row.version;
      isReady.current = true;
      setDraft(next);
      setBlocked(conflict.current);
      setReady(true);
      setStatus(recovery ? "Unsaved draft restored" : "Saved privately");
      if (conflict.current)
        setError(
          "This page changed while your draft was unsaved. Copy your draft before loading the saved note.",
        );
      saved(row);
    } catch (e) {
      if (!controller.signal.aborted && live.current) {
        setError(e instanceof Error ? e.message : "Unable to load note.");
        setStatus("Not loaded");
        if (e instanceof ApiError && [401, 403].includes(e.status))
          void refresh();
      }
    } finally {
      controllers.current.delete(controller);
    }
  }, [summary.id, owner, saved, refresh]);
  useEffect(() => {
    live.current = true;
    if (summary.version > 0) void load();
    return () => {
      live.current = false;
      for (const c of controllers.current) c.abort();
    };
  }, [load]);
  const save = useCallback(async () => {
    if (pending.current) return pending.current;
    if (!isReady.current) {
      if (pendingDraft(owner, summary.id))
        throw Error("Copy your unsaved draft before logging out.");
      return;
    }
    if (conflict.current)
      throw Error("Copy your draft, then load the latest saved note.");
    const task = (async () => {
      try {
        while (live.current && dirty()) {
          const snapshot = { ...current.current };
          const controller = new AbortController();
          controllers.current.add(controller);
          setStatus("Saving…");
          setError("");
          let row: Note;
          try {
            row = await api<Note>("/notes/" + summary.id, {
              method: "PUT",
              signal: controller.signal,
              body: JSON.stringify({
                owner,
                ...snapshot,
                version: version.current,
              }),
            });
          } finally {
            controllers.current.delete(controller);
          }
          if (!live.current) return;
          if (row.owner !== owner) throw Error("Your account changed.");
          baseline.current = { title: row.title, content: row.content };
          version.current = row.version;
          if (
            current.current.title === snapshot.title &&
            current.current.content === snapshot.content
          ) {
            current.current = { ...baseline.current };
            setDraft(current.current);
          }
          if (dirty())
            rememberDraft({
              owner,
              id: summary.id,
              ...current.current,
              version: row.version,
              updatedAt: row.updatedAt,
            });
          else forgetDraft(owner, summary.id);
          saved(row);
        }
        if (live.current) setStatus("Saved privately");
      } catch (e) {
        if (live.current) {
          const message =
            e instanceof Error
              ? e.message
              : "Could not save. Copy your draft before leaving.";
          setError(message);
          setStatus("Not saved");
          if (e instanceof ApiError && e.status === 409) {
            conflict.current = true;
            setBlocked(true);
          }
          if (e instanceof ApiError && [401, 403].includes(e.status))
            void refresh();
        }
        throw e;
      }
    })();
    pending.current = task;
    try {
      await task;
    } finally {
      pending.current = null;
    }
  }, [owner, summary.id, saved, refresh]);
  useEffect(() => {
    register(save);
    return () => register(null);
  }, [register, save]);
  useEffect(() => {
    if (!ready || blocked || !dirty()) return;
    const timer = setTimeout(() => void save().catch(() => {}), 800);
    return () => clearTimeout(timer);
  }, [draft, ready, blocked, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (isReady.current && dirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function edit(next: Draft) {
    current.current = next;
    rememberDraft({
      owner,
      id: summary.id,
      ...next,
      version: version.current,
      updatedAt: new Date().toISOString(),
    });
    setDraft(next);
    setStatus("Unsaved");
  }
  async function remove() {
    if (!window.confirm("Delete this note permanently?")) return;
    setDeleting(true);
    try {
      await save();
      await api("/notes/" + summary.id, {
        method: "DELETE",
        body: JSON.stringify({ owner, version: version.current }),
      });
      if (live.current) {
        forgetDraft(owner, summary.id);
        removed(summary.id);
      }
    } catch (e) {
      if (live.current)
        setError(e instanceof Error ? e.message : "Unable to delete.");
    } finally {
      if (live.current) setDeleting(false);
    }
  }
  return (
    <>
      <label className="sr-only" htmlFor="note-title">
        Note title
      </label>
      <input
        className="note-title"
        id="note-title"
        value={draft.title}
        disabled={busy || !ready || deleting}
        maxLength={140}
        onChange={(e) => edit({ ...current.current, title: e.target.value })}
        placeholder="Note title"
      />
      <label className="sr-only" htmlFor="private-note-text">
        Note text
      </label>
      <textarea
        id="private-note-text"
        value={draft.content}
        disabled={busy || !ready || deleting}
        maxLength={50000}
        onChange={(e) => edit({ ...current.current, content: e.target.value })}
        placeholder="Write your private note…"
      />
      <div className="notes-actions">
        <button
          onClick={() => void save().catch(() => {})}
          disabled={busy || !ready || blocked || deleting}
        >
          Save
        </button>
        <button
          onClick={() => void remove()}
          disabled={busy || !ready || deleting}
        >
          Delete
        </button>
        <span>{draft.content.length.toLocaleString()}/50,000</span>
      </div>
      <small role="status">
        {status} · Only {owner} can access these notes.
      </small>
      {error && (
        <div className="notes-save-error">
          <p role="alert" className="account-error">
            {error}
          </p>
          <button
            disabled={busy || deleting}
            onClick={() => {
              if (
                !dirty() ||
                window.confirm(
                  "Loading the saved note replaces this draft. Copy any unsaved text first. Continue?",
                )
              ) {
                forgetDraft(owner, summary.id);
                void load();
              }
            }}
          >
            Load saved note
          </button>
        </div>
      )}
    </>
  );
}
