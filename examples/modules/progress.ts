import { inject } from '@xmob/core/di';
import { effect } from '@xmob/core/signals';
import { Reviewed, Target } from './contracts';

class Progress {
  count = inject(Reviewed);
  startedAt = this.count();
}

export const providers = [Progress];

export function mount() {
  const progress = inject(Progress);
  const label = document.createElement('output');
  inject(Target).append(label);

  effect(() => {
    label.textContent = `Since connecting: ${progress.count() - progress.startedAt}`;
  });
  return () => label.remove();
}
