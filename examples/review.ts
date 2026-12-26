import { observable } from '@xmob/core';
import { inject } from '@xmob/core/di';
import { signal } from '@xmob/core/signals';

export class Review {
  constructor(readonly props: { files: readonly string[]; framework: string }) {}

  reviewed = observable.set<string>();
  pendingOnly = signal(false);
  toggleFilter = () => this.pendingOnly.update((value) => !value);

  get pending() {
    return this.props.files.filter((file) => !this.reviewed.has(file));
  }

  get visible() {
    return this.pendingOnly() ? this.pending : this.props.files;
  }
}

export class Row {
  constructor(readonly props: { file: string }) {}
  private review = inject(Review);

  get checked() {
    return this.review.reviewed.has(this.props.file);
  }

  toggle = () => {
    const { file } = this.props;
    const { reviewed } = this.review;
    if (!reviewed.delete(file)) reviewed.add(file);
  };
}
