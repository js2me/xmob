import { inject } from '@xmob/core';

export class ProductPage {
  createForm = inject.lazy(() => import('./product-form'));

  async openForm(id: number) {
    using form = await this.createForm({ id });
    return await form.open();
  }
}
