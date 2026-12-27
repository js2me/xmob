import { inject, makeAutoObservable } from '@xmob/core';

export class Review {
  reviewed = new Set<string>();
  pendingOnly = false;

  constructor(readonly props: { files: readonly string[]; framework: string }) {
    makeAutoObservable(this, { props: false });
  }

  toggleFilter = () => {
    this.pendingOnly = !this.pendingOnly;
  };

  get pending() {
    return this.props.files.filter((file) => !this.reviewed.has(file));
  }

  get visible() {
    return this.pendingOnly ? this.pending : this.props.files;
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
