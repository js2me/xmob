import { inject } from '@xmob/core';
import type { ProductForm } from './product-form';

type ShowDialog = (form: ProductForm, signal: AbortSignal) => Promise<boolean>;

export const showDialog = inject.token<ShowDialog>('showDialog', {
  factory: () => async (form, signal) => {
    signal.throwIfAborted();
    const value = window.prompt(`#${form.product.id}`, form.draft);
    if (value === null) return false;
    form.draft = value;
    return true;
  },
});
