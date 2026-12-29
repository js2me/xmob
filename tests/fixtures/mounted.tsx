import { autorun, component, inject, makeAutoObservable, type OnMount } from '@xmob/core';
import { Viewport } from '../../examples/models/viewport';

export const events: string[] = [];

class Feed {
  constructor() {
    window.setInterval(() => events.push('poll'), 61_000);
  }
}

@inject.model({ providers: [Feed] })
class Results implements OnMount {
  title = 'ready';
  feed = inject.get(Feed);

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this);
    autorun(() => {
      events.push('effect');
    });
    void fetch(window.location.origin + '/' + props.id, { headers: { accept: 'text/plain' } })
      .then((response) => response.text())
      .then((text) => {
        this.title = text;
      });
    globalThis.setTimeout(() => events.push('late'), 62_000);
  }

  get result() {
    return { title: this.title };
  }

  onMount(signal: AbortSignal) {
    if (this.feed !== inject.get(Feed)) throw new Error('Lost injection context');
    events.push('mount ' + document.querySelector('output')?.textContent);
    return () => events.push(signal.aborted ? 'stopped' : 'still running');
  }
}

function Subcomp() {
  const status = inject.get(Results);
  if (inject.get(Feed) !== status.feed) throw new Error('Expected the nearest feed');
  // SSR and hydration must agree on object identity within a single render.
  return <>{status.result === status.result ? status.result.title : 'uncached'}</>;
}

type Props = { id: string };
class BrowserOnly {
  constructor(readonly props: Props) {
    if (typeof window === 'undefined') throw Error('Created a client model on the server');
  }
}

function Loader(props: Props) {
  return <i>{'loader ' + props.id}</i>;
}

const content = (model: BrowserOnly) => <b>{model.props.id}</b>;
const Inline = component(BrowserOnly, content, {
  fallback: () => <Loader id={'parent ' + inject.get(Results).props.id} />,
});
const Text = component(BrowserOnly, content, { fallback: 'waiting' });
const Empty = component(BrowserOnly, content, { fallback: null });

const Page = component(Results, () => (
  <section>
    <output>
      <Subcomp />
    </output>
    <aside>
      <Viewport id={42} />
      <Inline id="inline" />
      <Text id="text" />
      <Empty id="empty" />
    </aside>
  </section>
));

export const view = () => <Page id="one" />;
