import { inject, Injector } from '@xmob/core';
import { showDialog } from './dialog';

export class ProductForm {
  private show = inject.get(showDialog);
  private signal = inject.get(Injector).signal;
  draft = '';

  constructor(readonly product: { id: number }) {}

  async open() {
    const saved = await this.show(this, this.signal);
    return saved ? this.draft : null;
  }
}

export default ProductForm;
