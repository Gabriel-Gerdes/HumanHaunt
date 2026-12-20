/** Runs async tasks one at a time in submission order; a failing task does not block later ones. */
export class SerialQueue {
  private tail: Promise<void> = Promise.resolve();

  async run(task: () => Promise<void>): Promise<void> {
    const previous = this.tail;
    let release: (() => void) | undefined;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await previous;
      await task();
    } finally {
      release?.();
    }
  }
}
