import type { DevEvent, Renderer } from '../../core/src/devtools-protocol.js';

export type { DevEvent, Renderer };

// Avoid the legacy v1 handler in already-open documents.
export const bridgeKey = '@xmob/chrome-extension/2';
export const pollInterval = 500;
// Allow missed polls and jitter; teardown may omit close.
export const lease = 2 * pollInterval + 100;
export type Group =
  'State' | 'Props' | 'Methods' | 'Providers' | 'Stores' | 'Root services' | 'Runtime';

export interface ComponentInfo {
  id: number;
  name: string;
  parent?: number;
  renderer: Renderer;
  hint: string;
  matches?: boolean;
  mounted: number;
}

export interface Row {
  id: string;
  name: string;
  value: string;
  path?: string;
  revision?: string;
  kind:
    | 'value'
    | 'observable'
    | 'computed'
    | 'getter'
    | 'method'
    | 'action'
    | 'flow'
    | 'provider'
    | 'error';
  type?: string;
  owner?: string;
  version?: number;
  readers?: string[];
  dependencies?: string[];
  expandable?: boolean;
  editable?: boolean;
  callable?: boolean;
  readable?: boolean;
  evaluated?: boolean;
  children?: Row[];
  more?: boolean;
}

export interface Section {
  name: Group;
  rows: Row[];
}

export function observablePath(session: string, id: number) {
  return '0/observable/' + session + '/' + id;
}

// Watches may point at a nested property within an inspected box.
export function observableRoot(path: string) {
  return path.startsWith('0/observable/') ? path.split('/').slice(0, 4).join('/') : undefined;
}

export interface ObservableInfo {
  id: string;
  row?: Row;
  name?: string;
  modelId?: number;
  readers?: string[];
  version?: number;
}

export interface Read {
  observable?: string;
  kind: 'read';
  paused?: boolean;
  captureValues?: boolean;
  captureChanges?: boolean;
  pendingCall?: string;
  selected?: number;
  expanded: string[];
  watches: string[];
  limits: Record<string, number>;
  after?: number;
  search?: string;
}

export interface Operation {
  kind: 'set' | 'call' | 'get' | 'console' | 'copy';
  id: string;
  input?: string;
  revision?: string;
}

export interface Request {
  token: string;
  document?: string;
  task: Read | Operation | { kind: 'close'; suspend?: boolean } | { kind: 'keepalive' };
}

export interface Result {
  message: string;
  error?: boolean;
  pending?: boolean;
  callId?: string;
  copy?: string;
}

export interface Snapshot {
  observable?: ObservableInfo;
  document: string;
  graph: string;
  connected: boolean;
  graphSession?: string;
  recorderSession?: string;
  traceLinks?: boolean;
  captureValuesAvailable?: boolean;
  captureValuesActive?: boolean;
  components: ComponentInfo[];
  selected?: number;
  sections: Section[];
  runtime: Row[];
  stores: Row[];
  services: Row[];
  pins: Row[];
  events: DevEvent[];
  sequence: number;
  result?: Result;
}

export type Reply = Snapshot | Result | { absent: true } | { install: true };
