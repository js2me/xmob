import { component } from '@xmob/core';

type Props = { id: number };

class ViewportModel {
  width = window.innerWidth;

  constructor(readonly props: Props) {}
}

function Loader(props: Props) {
  return <span>{`#${props.id}…`}</span>;
}

const View = (model: ViewportModel) => (
  <output>{`#${model.props.id} · ${model.width}px`}</output>
);

export const Viewport = component(ViewportModel, View, { fallback: Loader });
