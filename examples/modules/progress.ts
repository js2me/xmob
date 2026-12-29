import { autorun, inject } from '@xmob/core';
import { ui } from '../locale';
import { Reviewed, Target } from './contracts';

class Progress {
  count = inject.get(Reviewed);
  startedAt = this.count();
}

export const providers = [Progress];

export function mount() {
  const progress = inject.get(Progress);
  const label = document.createElement('output');
  inject.get(Target).append(label);

  autorun(() => {
    const reviewed = progress.count() - progress.startedAt;
    label.textContent = ui.since + reviewed;
  });
  return () => label.remove();
}
