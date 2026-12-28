import { reaction, runInAction, untracked } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import type { RawQuery } from './search.js';
import type { Disposer, Location } from './history.js';
import { Lifetime, runAll, waitForGuard, type Change, type Pending } from './lifetime.js';
import type { RouteOwner } from './route.js';
import type { VirtualOptions, VirtualRoute } from './types.js';

export class Virtual<P extends object, M> implements VirtualRoute<P, M> {
  private readonly value = signal<P | null>(null);
  readonly pending = signal<Pending>(undefined);
  readonly depth = 0;
  readonly order: number;
  private readonly lifetime: Lifetime;
  private transition?: AbortController;
  private disposed = false;
  private started = false;
  readonly cleanups: Disposer[] = [];

  constructor(
    private owner: RouteOwner,
    private options: VirtualOptions<P, M>,
    forget: Disposer,
  ) {
    this.order = owner.nextOrder();
    this.lifetime = new Lifetime(options);
    this.cleanups.push(forget);
  }

  get query() {
    return this.owner.router.query.data;
  }
  get params() {
    return this.value.get();
  }
  get meta() {
    return this.options.meta as M;
  }
  get signal() {
    return this.lifetime.active.get();
  }
  get isOpened() {
    return this.value.get() !== null;
  }
  get isOpening() {
    return this.pending.get() === 'opening';
  }
  get isClosing() {
    return this.pending.get() === 'closing';
  }
  get isIndex() {
    return !!this.options.index;
  }

  start() {
    if (this.disposed || this.started) return;
    this.started = true;
    const { checkOpened, afterUpdate } = this.options;
    if (checkOpened || afterUpdate) {
      const stop = reaction(
        () => ({ show: checkOpened?.(this), query: afterUpdate && this.query }),
        ({ show, query }, prev) => {
          if (this.disposed) return;
          if (!this.transition && this.pending.get()) {
            // A reactive dependency changed during the URL guard.
            this.owner.refresh();
            return;
          }
          if (this.transition) {
            // Ignore the expected feedback from a manual query write. If the
            // source reverses direction, an older guard must not keep it pending.
            if (show !== undefined && show !== prev.show && show !== this.isOpening) {
              this.transition.abort();
              this.transition = undefined;
              this.pending.set(undefined);
            } else return;
          }
          if (show !== undefined && show !== this.isOpened) {
            void this.change(show ? this.defaults() : null, false).catch(this.owner.report);
          } else if (query && show === prev.show && query !== prev.query && this.params) {
            this.lifetime.sync({
              params: this.params,
              query,
              location: this.owner.router.location,
            });
          }
        },
        { onError: this.owner.report, manualCleanup: true },
      );
      if (this.disposed) stop();
      else this.cleanups.push(stop);
    }
  }

  // A query-driven modal can veto Back or Forward just like a page. Preview
  // only its query field, keeping the committed router visible to all guards.
  stage(location: Location, query: RawQuery): Change | undefined {
    const { checkOpened, beforeOpen, beforeClose } = this.options;
    if (!checkOpened || !this.started || this.disposed || this.transition) return;
    const view =
      location === this.owner.router.location
        ? this
        : Object.create(this, { query: { value: query } });
    const show = checkOpened(view);
    if (show === this.isOpened) return;
    const params = show ? this.defaults() : this.params!;
    const guard = show ? beforeOpen : beforeClose;
    const fields = show ? query : this.query;
    return {
      route: this,
      phase: show ? 'opening' : 'closing',
      check: guard && ((signal) => guard({ params, query: fields, location, signal })),
      publish: () => this.value.set(show ? params : null),
      sync: () => this.lifetime.sync(this.isOpened ? { params, query, location } : null),
    };
  }

  private defaults() {
    return this.options.initialParams ?? ({} as P);
  }

  open = (options?: { params?: P }) =>
    untracked(() => this.change(options?.params ?? this.defaults(), true));
  close = () => untracked(() => this.change(null, true));

  private async change(next: P | null, manual: boolean): Promise<boolean> {
    if (this.disposed || !this.started) return false;
    const previous = this.transition;
    const task = (this.transition = new AbortController());
    // Invalidate a still-pending URL preview before a manual change takes over.
    if (!previous && this.pending.get()) this.owner.refresh();
    const { signal } = task;
    previous?.abort();
    const params = next ?? this.params;
    try {
      if (signal.aborted || !params) return false;
      const config = this.options;
      const guard = next ? config.beforeOpen : config.beforeClose;
      const handler = next ? config.open : config.close;
      runInAction(() => this.pending.set(next ? 'opening' : 'closing'));
      for (const hook of [guard, manual && handler]) {
        if (signal.aborted) return false;
        if (!hook) continue;
        const result = await waitForGuard(
          hook({
            params,
            signal,
            query: this.query,
            location: this.owner.router.location,
          }),
          signal,
        );
        if (signal.aborted || result === false) return false;
        if (result && typeof result === 'object') return this.owner.router.navigate(result);
      }
      if (config.checkOpened && config.checkOpened(this) !== !!next) return false;
      if (signal.aborted) return false;
      runInAction(() => {
        this.transition = undefined;
        this.pending.set(undefined);
        this.value.set(next);
        this.lifetime.sync(
          next && { params: next, query: this.query, location: this.owner.router.location },
        );
      });
      return true;
    } finally {
      if (this.transition === task) {
        this.transition = undefined;
        runInAction(() => this.pending.set(undefined));
        task.abort();
      }
    }
  }

  destroy = () => {
    if (this.disposed) return;
    this.disposed = true;
    if (!this.transition && this.pending.get()) this.owner.refresh();
    this.transition?.abort();
    runInAction(() => {
      this.value.set(null);
      this.pending.set(undefined);
      runAll([...this.cleanups.splice(0), () => this.lifetime.sync(null)]);
    });
  };
}
