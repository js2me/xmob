import { observer } from '@xmob/react';
import { forwardRef } from 'react';

type Props = { id: string; title: string };

const View = ({ id, title }: Props) => <h1 id={id}>{title}</h1>;
View.defaultProps = { title: 'Dialog' };
const Heading = observer(View);
Heading.propTypes = {};
const Field = observer(
  Object.assign(
    forwardRef<HTMLInputElement, Props>((props, ref) => <input {...props} ref={ref} />),
    { defaultProps: View.defaultProps },
  ),
);

<Heading id="heading" />;
<Field id="field" />;
// @ts-expect-error Only title has a default.
<Heading title="Steps" />;
// @ts-expect-error forwardRef also requires id.
<Field title="Steps" />;
