// Internal browser protocol, also used by the unpacked extension. Keep this
// file type-only. Neither side needs to import the other's runtime.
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
}

export interface DevRegistry {
  version: 1;
  models: Map<number, WeakRef<DevModel>>;
  stores: Map<number, { name?: string; ref: WeakRef<object> }>;
  roots: Map<number, WeakRef<{ readonly destroyed: boolean }>>;
  owners: WeakMap<object, number>;
  providers: WeakMap<object, ReadonlyMap<unknown, { value?: unknown }>>;
  methods: WeakMap<Function, 'action' | 'flow'>;
  // Only panel heartbeats extend the trace lease. Never keep arguments,
  // results, observers or models alive in the activity buffer.
  recordUntil: number;
  events: DevEvent[];
  sequence: number;
}
