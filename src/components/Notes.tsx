import { useEffect, useState } from "react";

const NOTES_KEY = "cio-atlas-shared-notes-v1";
export function Notes() {
  const [notes, setNotes] = useState(() => {
    try { return localStorage.getItem(NOTES_KEY) ?? ""; }
    catch { return ""; }
  });
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === NOTES_KEY) { setNotes(event.newValue ?? ""); setSaved(true); }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function update(value: string) {
    setNotes(value);
    try { localStorage.setItem(NOTES_KEY, value); setSaved(true); }
    catch { setSaved(false); }
  }
  return (
    <aside className="shared-notes" aria-label="Notes">
      <details>
        <summary>Notes</summary>
        <label htmlFor="shared-notes-text">Your notes across all sections</label>
        <textarea id="shared-notes-text" value={notes} onChange={e => update(e.target.value)}
          maxLength={50000} placeholder="Write a note…" />
        <small role="status">{saved ? "Saved in this browser · shared across pages" : "Could not save in this browser. Copy your notes before leaving."}</small>
      </details>
    </aside>
  );
}
