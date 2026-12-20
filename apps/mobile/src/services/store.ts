type Listener = () => void;

/** Minimal observable value, shaped for React's useSyncExternalStore. */
export class Store<TState> {
  private readonly listeners = new Set<Listener>();

  constructor(private state: TState) {}

  readonly get = (): TState => this.state;

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  update(change: (state: TState) => TState): void {
    const next = change(this.state);
    if (Object.is(next, this.state)) {
      return;
    }
    this.state = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
