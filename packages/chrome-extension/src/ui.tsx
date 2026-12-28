import { useEffect, useRef, type ReactNode } from 'react';
import { Search, X, type LucideIcon } from 'lucide-react';

export function IconButton({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
  className = '',
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={'icon ' + className}
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={15} />
    </button>
  );
}

export function Filter({
  value,
  change,
  placeholder,
  shortcut,
}: {
  value: string;
  change: (term: string) => void;
  placeholder: string;
  shortcut?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    function focus(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        ref.current?.select();
      }
    }
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, [shortcut]);
  return (
    <label className="filter">
      <Search size={14} />
      <input
        ref={ref}
        value={value}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(event) => change(event.target.value)}
        spellCheck={false}
        onKeyDown={(e) => {
          if (e.key === 'Escape') change('');
        }}
      />
      {value && <IconButton label="Clear search" icon={X} onClick={() => change('')} />}
    </label>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Icon size={26} />
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function time(at: number) {
  const date = new Date(at);
  return (
    date.toTimeString().slice(0, 8) + '.' + String(date.getMilliseconds()).padStart(3, '0')
  );
}
