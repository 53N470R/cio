export function createPreferenceWriter<T>(
  write: (value: T) => Promise<unknown>,
): (value: T) => Promise<void> {
  let tail = Promise.resolve();
  return (value) => {
    const job = tail
      .catch(() => {})
      .then(() => write(value))
      .then(() => {});
    tail = job;
    return job;
  };
}
