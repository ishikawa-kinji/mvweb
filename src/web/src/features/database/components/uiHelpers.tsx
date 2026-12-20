import type { ReactNode } from 'react';

export function DbCard({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function DbField({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[11px] font-medium text-slate-400">{label}</label>
      {children}
    </div>
  );
}

export const dbInputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60';

export const dbSelectCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60';
