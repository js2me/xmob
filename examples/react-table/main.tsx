import { createRoot } from 'react-dom/client';
import './style.css';

const params = new URLSearchParams(location.search);
const useXmob = params.get('lib') === 'xmob';
const history = params.get('view') === 'stock';
const { default: Demo, History } = await (useXmob ? import('./xmob') : import('./mobx'));

function link(lib: string, stock = history) {
  const query = new URLSearchParams(params);
  query.set('lib', lib);
  query.set('view', stock ? 'stock' : 'table');
  return '?' + query;
}

createRoot(document.getElementById('app')!).render(
  <>
    <nav aria-label="Compare React implementations">
      <div className="libraries">
        <a href={link('mobx')} aria-current={!useXmob ? 'page' : undefined}>
          MobX 7
        </a>
        <a href={link('xmob')} aria-current={useXmob ? 'page' : undefined}>
          xmob
        </a>
      </div>
      <a className="switch" href={link(useXmob ? 'xmob' : 'mobx', !history)}>
        <svg
          viewBox="0 0 20 20"
          width="17"
          height="17"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          {history ? (
            <>
              <rect x="2" y="3" width="16" height="14" rx="2" />
              <path d="M2 8h16M2 12.5h16M8 8v9" />
            </>
          ) : (
            <path d="M3 17V9m7 8V3m7 14V6" strokeWidth="3" />
          )}
        </svg>
        {history ? 'Table' : 'Chart'}
      </a>
    </nav>
    {history ? <History /> : <Demo />}
  </>,
);
