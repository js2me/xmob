import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  Boxes,
  Check,
  CircleAlert,
  Cpu,
  ExternalLink,
  GitFork,
  LoaderCircle,
  Pause,
  Pin,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react';
import { Connection, inDevTools, observeTarget, origins } from './connection.js';
import { Empty, IconButton } from './ui.js';
import { useInspection } from './use-inspection.js';
import { TracePanel } from './trace-panel.js';
import { Components, Runtime, Watches } from './views.js';
import './panel.css';

const version = chrome.runtime.getManifest().version;
const tabs = {
  Components: [Boxes, Components],
  Runtime: [Cpu, Runtime],
  Watches: [Pin, Watches],
  'Trace Explorer': [GitFork, null],
  Activity: [Activity, null],
} as const;

type Tab = keyof typeof tabs;

function SiteAccess() {
  const [allowed, setAllowed] = useState(false);
  const [warning, setWarning] = useState('');
  useEffect(() => {
    const update = () => void chrome.permissions.contains({ origins }).then(setAllowed);
    update();
    chrome.permissions.onAdded.addListener(update);
    chrome.permissions.onRemoved.addListener(update);
    return () => {
      chrome.permissions.onAdded.removeListener(update);
      chrome.permissions.onRemoved.removeListener(update);
    };
  }, []);
  return (
    <>
      <button
        className="access"
        onClick={async () => {
          try {
            if (allowed) await chrome.permissions.remove({ origins });
            else await chrome.permissions.request({ origins });
          } catch {
            setWarning('Change site access in Chrome’s extension settings.');
          }
        }}
      >
        <ShieldCheck size={14} />
        {allowed ? 'Remove automatic access' : 'Allow all HTTP and HTTPS sites'}
      </button>
      {warning && <div className="danger">{warning}</div>}
    </>
  );
}

function Settings() {
  const [theme, setTheme] = useState(localStorage.getItem('theme') ?? 'system');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prefersDark = matchMedia('(prefers-color-scheme: dark)');
    const update = () =>
      document.documentElement.classList.toggle(
        'dark',
        theme === 'dark' || (theme === 'system' && prefersDark.matches),
      );
    update();
    localStorage.setItem('theme', theme);
    prefersDark.addEventListener('change', update);
    return () => prefersDark.removeEventListener('change', update);
  }, [theme]);
  useEffect(() => {
    if (!open) return;
    function close(e: Event) {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div ref={container}>
      <IconButton
        label="Settings"
        icon={Settings2}
        active={open}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="settings">
          <label>
            Theme
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          {!inDevTools && (
            <>
              <p>
                By default, click the toolbar icon to inspect each tab. Automatic access lets
                the panel follow tab changes.
              </p>
              <SiteAccess />
            </>
          )}
          <div className="release">
            <span>xmob v{version}</span>
            <a
              href={
                'https://github.com/js2me/xmob/releases/tag/%40xmob/chrome-extension%40' +
                version
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              Release notes <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function Workspace({
  tab,
  setTab,
  connection,
  reason,
  retry,
}: {
  tab: Tab;
  setTab: (tab: Tab) => void;
  connection?: Connection;
  reason?: string;
  retry: () => void;
}) {
  const data = useInspection(connection);
  const { snapshot, message, error, paused } = data;
  const View = tabs[tab][1];
  const jump = (id: number) => {
    if (id) data.setSelected(id);
    setTab(id ? 'Components' : 'Runtime');
  };
  const status = paused ? 'Paused' : snapshot ? 'Live' : 'Waiting';
  return (
    <>
      <header>
        <img src="icon.png" alt="" />
        <b>xmob</b>
        <span className={'status ' + status.toLowerCase()}>{status}</span>
        <span className="spacer" />
        <IconButton
          icon={paused ? Play : Pause}
          label={paused ? 'Resume' : 'Pause'}
          disabled={!connection}
          onClick={() => data.setPaused(!paused)}
        />
        <IconButton
          icon={RefreshCw}
          label="Refresh"
          onClick={connection ? data.refresh : retry}
        />
        <Settings />
      </header>
      {snapshot ? (
        <>
          <nav aria-label="Inspector">
            {(Object.keys(tabs) as Tab[]).map((name) => {
              const Icon = tabs[name][0];
              const count =
                name === 'Components'
                  ? snapshot.components.length
                  : name === 'Watches'
                    ? data.pins.length
                    : 0;
              return (
                <button
                  key={name}
                  aria-current={tab === name}
                  data-tab={name}
                  onClick={() => setTab(name)}
                >
                  <Icon size={14} />
                  {name}
                  {!!count && <span>{count}</span>}
                </button>
              );
            })}
          </nav>
          {View && <View data={data} snapshot={snapshot} jump={jump} />}
          <TracePanel
            key={data.traceEpoch}
            data={data}
            snapshot={snapshot}
            jump={jump}
            tab={tab}
            navigate={setTab}
          />
        </>
      ) : reason ? (
        <Empty icon={ShieldCheck} title="Site access needed">
          {reason}
          <SiteAccess />
        </Empty>
      ) : error ? (
        <Empty icon={Unplug} title={error}>
          {error === 'No xmob runtime found' &&
            'Open an app using @xmob/core. Run the app in development mode to inspect components.'}
          {!paused && <p>Reconnecting automatically…</p>}
        </Empty>
      ) : (
        <Empty icon={LoaderCircle} title="Connecting…" />
      )}
      {message && (
        <div className={'notice' + (message.error ? ' failed' : '')} role="status">
          {message.error ? (
            <CircleAlert size={16} />
          ) : message.pending ? (
            <LoaderCircle size={16} />
          ) : (
            <Check size={16} />
          )}
          <span>{message.message}</span>
          <IconButton label="Dismiss" icon={X} onClick={() => data.setMessage(undefined)} />
        </div>
      )}
    </>
  );
}

function App() {
  const [tab, setTab] = useState<Tab>('Components');
  const [target, setTarget] = useState<{ connection?: Connection; reason?: string }>({});
  const [revision, setRevision] = useState(0);
  useEffect(
    () =>
      observeTarget((current, reason) => {
        setTarget({ connection: current && new Connection(current), reason });
      }),
    [revision],
  );
  return (
    <Workspace
      key={target.connection?.token}
      tab={tab}
      setTab={setTab}
      {...target}
      retry={() => setRevision((v) => v + 1)}
    />
  );
}

createRoot(document.getElementById('root')!).render(<App />);
