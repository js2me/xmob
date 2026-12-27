import { component, inject, makeAutoObservable, type OnMount } from '@xmob/core';
import { effect } from '@xmob/core/signals';

export const events: string[] = [];

class Feed {
  constructor() {
    window.setInterval(() => events.push('poll'), 61_000);
  }
}

class Results implements OnMount {
  title = 'ready';
  feed = inject(Feed);

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this);
    effect(() => {
      events.push('effect');
    });
    void fetch(window.location.origin + '/' + props.id, { headers: { accept: 'text/plain' } })
      .then((response) => response.text())
      .then((text) => {
        this.title = text;
      });
    globalThis.setTimeout(() => events.push('late'), 62_000);
  }

  onMount(signal: AbortSignal) {
    if (this.feed !== inject(Feed)) throw new Error('Lost injection context');
    events.push('mount ' + document.querySelector('output')?.textContent);
    return () => events.push(signal.aborted ? 'stopped' : 'still running');
  }
}

function Subcomp() {
  const status = inject(Results);
  return <>{status.title}</>;
}

const Page = component(
  Results,
  () => (
    <output>
      <Subcomp />
    </output>
  ),
  { providers: [Feed] },
);

export const view = () => <Page id="one" />;
