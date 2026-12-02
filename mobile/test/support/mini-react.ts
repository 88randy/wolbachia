/** A tiny deterministic React: state, refs, memo and dependency-aware effects, rendered by hand. */
type Deps = readonly unknown[] | undefined;
interface Cell {
  deps: Deps;
  value: unknown;
  ran?: boolean;
  set?: (next: unknown) => void;
}
interface Store {
  readonly cells: Cell[];
  cursor: number;
  pending: (() => void)[];
}

const changed = (before: Deps, after: Deps) =>
  after === undefined ||
  before === undefined ||
  before.length !== after.length ||
  after.some((value, index) => !Object.is(value, before[index]));

function cellOf(store: Store, init: () => Cell): Cell {
  const index = store.cursor++;
  return (store.cells[index] ??= init());
}

function memoOf(store: Store, make: () => unknown, deps: Deps) {
  const own = cellOf(store, () => ({ deps, value: make() }));
  if (changed(own.deps, deps)) Object.assign(own, { deps, value: make() });
  return own.value;
}

/** State with a STABLE setter, as in React: effects that depend on it do not re-run. */
function stateOf(store: Store, initial: unknown) {
  const own = cellOf(store, () => {
    const created: Cell = {
      deps: undefined,
      value: typeof initial === "function" ? (initial as () => unknown)() : initial,
    };
    created.set = (next) => {
      created.value =
        typeof next === "function" ? (next as (value: unknown) => unknown)(created.value) : next;
    };
    return created;
  });
  return [own.value, own.set];
}

function effectOf(store: Store, effect: () => void, deps: Deps) {
  const own = cellOf(store, () => ({ deps: undefined, value: undefined }));
  if (own.ran && !changed(own.deps, deps)) return;
  Object.assign(own, { deps, ran: true });
  store.pending.push(effect);
}

export function miniReact() {
  const store: Store = { cells: [], cursor: 0, pending: [] };
  return {
    /** Call before each render. */
    begin: () => {
      store.cursor = 0;
      store.pending = [];
    },
    /** Runs the effects whose dependencies changed, like React after a commit. */
    flush: () => {
      const run = store.pending;
      store.pending = [];
      run.forEach((effect) => {
        effect();
      });
    },
    react: {
      useState: (initial: unknown) => stateOf(store, initial),
      useRef: (initial: unknown) =>
        cellOf(store, () => ({ deps: undefined, value: { current: initial } })).value,
      useMemo: (make: () => unknown, deps: Deps) => memoOf(store, make, deps),
      useCallback: (callback: unknown, deps: Deps) => memoOf(store, () => callback, deps),
      useEffect: (effect: () => void, deps: Deps) => {
        effectOf(store, effect, deps);
      },
    },
  };
}
