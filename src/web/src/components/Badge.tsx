import type { ReactNode } from 'react';

type Variant = 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';

const classes: Record<Variant, string> = {
  slate: 'bg-slate-800 text-slate-300 border-slate-700',
  indigo: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

export function Badge({
  variant = 'slate',
  children,
  className = '',
}: {
  variant?: Variant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${classes[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function roleBadgeVariant(role: string): Variant {
  if (role === 'admin') return 'amber';
  if (role === 'editor') return 'indigo';
  return 'slate';
}
