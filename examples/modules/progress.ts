import { autorun, inject } from '@xmob/core';
import { Clicks, Target } from './contracts';

class Progress {
  count = inject.get(Clicks);
  startedAt = this.count();
}

export const providers = [Progress];

export function mount() {
  const progress = inject.get(Progress);
  const counter = document.createElement('output');
  counter.setAttribute('aria-labelledby', 'module-label');
  inject.get(Target).append(counter);

  autorun(() => {
    counter.value = String(progress.count() - progress.startedAt);
  });
  return () => counter.remove();
}
