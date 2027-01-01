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

export interface TraceCause {
  write: number;
  via?: string[];
}

export interface DevEvent {
  observableId?: number;
  reactionId?: number;
  storeId?: number;
  causes?: TraceCause[];
  partial?: boolean;
  phase?: 'queued' | 'notified' | 'effect';
  notificationSeq?: number;
  change?: { before: string; after: string };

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
  stack?: string;
  endSeq?: number;
  parentSeq?: number;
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
  resetRecording?(): void;
  captureValues?: boolean;
  captureChanges?: boolean;
  traceLinks?: boolean;
  traceDetails?: boolean;
  events: DevEvent[];
  sequence: number;
}
