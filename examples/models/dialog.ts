import { InjectionToken } from '@xmob/core';
import type { ProductForm } from './product-form';

type ShowDialog = (form: ProductForm, signal: AbortSignal) => Promise<boolean>;

export const showDialog = new InjectionToken<ShowDialog>('showDialog', {
  factory: () => async (form, signal) => {
    signal.throwIfAborted();
    const value = window.prompt(`#${form.product.id}`, form.draft);
    if (value === null) return false;
    form.draft = value;
    return true;
  },
});
