// Type-only protocol shared with the browser extension.
export type Renderer = 'React' | 'Solid' | 'Model';

export interface DevModel {
  id: number;
  name: string;
  renderer: Renderer;
  mounted: number;
  owner: { readonly parent?: object; readonly destroyed: boolean };
  model: object;
  props: object;
  run<T>(fn: () => T): T;
}

export type EventKind = 'mount' | 'unmount' | 'action' | 'write' | 'reaction' | 'flow';

export interface DevEvent {
  seq: number;
  at: number;
  kind: EventKind;
  label: string;
  modelId?: number;
  modelName?: string;
  depth: number;
  pending: number;
  readers?: number;
  args?: string;
  previous?: string;
  next?: string;
  stack?: string;
}

export interface DevRegistry {
  version: 1;
  models: Map<number, WeakRef<DevModel>>;
  stores: Map<number, { name?: string; ref: WeakRef<object> }>;
  roots: Map<number, WeakRef<{ readonly destroyed: boolean }>>;
  owners: WeakMap<object, number>;
  providers: WeakMap<object, ReadonlyMap<unknown, { value?: unknown }>>;
  methods: WeakMap<Function, 'action' | 'flow'>;
  // Only heartbeats renew the lease; activity must not retain app objects.
  recordUntil: number;
  captureValues?: boolean;
  recordChange?: (target: object, previous: unknown, next: unknown) => void;
  events: DevEvent[];
  sequence: number;
}
