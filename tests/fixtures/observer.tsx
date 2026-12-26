import * as xmob from '@xmob/core';

const count = xmob.observable.box(0);

export const FileList = xmob.observer(() => (
  <button onClick={() => count.set(count.get() + 1)}>{count.get()}</button>
));
