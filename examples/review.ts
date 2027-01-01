import { inject, makeAutoObservable, observable } from '@xmob/core';

class ReviewedFiles {
  paths = observable.set<string>();

  toggle(file: string) {
    if (!this.paths.delete(file)) this.paths.add(file);
  }
}

export class Review {
  private reviewed = inject.scoped(ReviewedFiles);
  pendingOnly = false;

  constructor(readonly props: { files: readonly string[]; framework: string }) {
    makeAutoObservable(this, { props: false });
  }

  toggleFilter = () => {
    this.pendingOnly = !this.pendingOnly;
  };

  get marked() {
    return [...this.reviewed.paths];
  }

  get pending() {
    return this.props.files.filter((file) => !this.reviewed.paths.has(file));
  }

  get visible() {
    return this.pendingOnly ? this.pending : this.props.files;
  }
}

export class Row {
  private reviewed = inject.get(ReviewedFiles);

  constructor(readonly props: { file: string }) {}

  get checked() {
    return this.reviewed.paths.has(this.props.file);
  }

  toggle = () => {
    this.reviewed.toggle(this.props.file);
  };
}
