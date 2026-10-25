// Local counterpart of the centrally scheduled Worker. Does not run in the browser.
async function tick() {
  try {
    const r = await fetch("http://127.0.0.1:8787/api/ingest", {
      method: "POST",
    });
    if (r.ok) console.log("Local ingestion cycle", await r.json());
    else console.log("Local ingestion pending:", r.status);
  } catch {
    console.log("Waiting for local API…");
  }
}
await tick();
setInterval(tick, 60_000);
