import { inject, InjectionToken } from '@xmob/core/di';
import { computed, signal, type Signal } from '@xmob/core/signals';
import { observable } from '@xmob/core';

export const Files = new InjectionToken<Signal<string[]>>('files');

export class Review {
  files = inject(Files);
  reviewed = observable.set<string>();
  pendingOnly = signal(false);
  pending = computed(() => this.files().filter((file) => !this.reviewed.has(file)));
  visible = computed(() => (this.pendingOnly() ? this.pending() : this.files()));

  toggle(file: string) {
    if (!this.reviewed.delete(file)) this.reviewed.add(file);
  }
}
