import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createInjector, inject, Injector } from '@xmob/core';

const root = createInjector();
const prepared = new Injector([], root, true);
const blocked = Promise.withResolvers();
const refs = [];

class Form {}

async function openAndClose() {
  const page = root.createChild();
  const create = page.run(() => inject.lazy(() => blocked.promise));
  const call = create().catch((error) => assert.equal(error, page.signal.reason));
  page.destroy();
  await call;
  refs.push(new WeakRef(page));

  for (const owner of [root, prepared]) {
    const form = owner.run(() => inject(Form));
    refs.push(new WeakRef(form));
    form[Symbol.dispose]();
  }
}

for (let i = 0; i < 20; i++) await openAndClose();
// Weak references are kept alive until the end of the current JS job.
for (let attempt = 0; attempt < 10; attempt++) {
  await setImmediate();
  global.gc();
  if (refs.every((ref) => !ref.deref())) break;
}

assert.equal(refs.filter((ref) => ref.deref()).length, 0);
// Keep both the module promise and the declaring scopes alive throughout collection.
blocked.resolve(Form);
prepared.destroy();
root.destroy();
