import { autorun, inject } from '@xmob/core';
import { ui } from '../locale';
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

  autorun(() => {
    const reviewed = progress.count() - progress.startedAt;
    label.textContent = ui.since + reviewed;
  });
  return () => label.remove();
}
