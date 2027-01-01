import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Copy } from 'lucide-react';
import { inDevTools } from './connection.js';
import {
  content,
  findSourceResource,
  internal,
  location,
  mapFrames,
  sourceFrames,
} from './source-resources.js';
import { IconButton } from './ui.js';

export function TraceStack({
  stack,
  expanded = false,
  copy,
}: {
  stack: string;
  expanded?: boolean;
  copy?: (text: string) => void;
}) {
  const [message, setMessage] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [opened, setOpened] = useState(expanded);
  const raw = useMemo(() => sourceFrames(stack), [stack]);
  const [frames, setFrames] = useState(raw);
  useEffect(() => {
    if (!opened || !inDevTools) return;
    let mounted = true;
    void chrome.devtools.inspectedWindow
      .getResources()
      .then((resources) => mapFrames(raw, resources))
      .then((mapped) => {
        if (mounted) setFrames(mapped);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [raw, opened]);
  if (!frames.length) return <pre className="trace-value">{stack}</pre>;
  const app = frames.find((frame) => !internal(frame));
  const count = frames.filter(internal).length;
  async function open(index: number) {
    setMessage('');
    try {
      const resources = await chrome.devtools.inspectedWindow.getResources();
      const mapped = resources.find((item) => item.url === frames[index].url);
      const frame = mapped ? frames[index] : raw[index];
      const script = mapped ?? findSourceResource(frame.url, resources);
      if (!script) throw new Error('Frame URL is not available as a page resource.');
      await content(script);
      await new Promise<void>((resolve, reject) =>
        chrome.devtools.panels.openResource(
          script.url,
          Math.max(0, frame.line - 1),
          Math.max(0, frame.column - 1),
          () => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve();
          },
        ),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load source.');
    }
  }
  const write =
    copy ??
    ((text: string) =>
      void navigator.clipboard.writeText(text).then(
        () => setMessage('Copied'),
        () => setMessage('Copy failed'),
      ));
  return (
    <details
      className="trace-stack"
      open={opened}
      onToggle={(e) => setOpened(e.currentTarget.open)}
    >
      <summary>
        Call stack · {frames.length} frames {app && ' · ' + location(app)}
      </summary>
      <div className="trace-stack-list">
        <div className="trace-stack-tools">
          <button onClick={() => write(stack)}>
            <Copy size={12} />
            Copy stack
          </button>
          {count > 0 && app && (
            <button onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Hide internal frames' : 'Show ' + count + ' internal'}
            </button>
          )}
        </div>
        {frames.map((frame, index) => {
          const hidden = internal(frame);
          if (app && hidden && !showAll) return null;
          return (
            <div key={index} className={'trace-stack-frame' + (hidden ? ' internal' : '')}>
              <span>
                <code title={frame.name}>{frame.name}</code>
                <small title={location(frame, true)}>{location(frame)}</small>
              </span>
              <IconButton
                icon={Copy}
                label={'Copy path for frame ' + (index + 1)}
                onClick={() => write(location(frame, true))}
              />
              {inDevTools && raw[index].url !== '<anonymous>' && (
                <button
                  aria-label={'Open frame ' + (index + 1) + ' in Sources'}
                  onClick={() => void open(index)}
                >
                  Sources <ArrowUpRight size={12} />
                </button>
              )}
            </div>
          );
        })}
        {message && (
          <small
            role="status"
            className={'trace-source-note' + (message === 'Copied' ? '' : ' danger')}
          >
            {message}
          </small>
        )}
      </div>
    </details>
  );
}
