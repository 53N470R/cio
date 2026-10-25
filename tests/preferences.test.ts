import { test } from "node:test";
import assert from "node:assert/strict";
import { createPreferenceWriter } from "../src/preference-sync";
test("preference writes are serialized so slower earlier selections cannot overwrite the latest", async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  const saved: string[] = [];
  const enqueue = createPreferenceWriter<string>(async (value) => {
    if (value === "old") await gate;
    saved.push(value);
  });
  const a = enqueue("old"),
    b = enqueue("new");
  await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(saved, []);
  release();
  await Promise.all([a, b]);
  assert.deepEqual(saved, ["old", "new"]);
});
