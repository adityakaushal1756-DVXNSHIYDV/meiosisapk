import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="p-8 pb-4 flex flex-col md:flex-row md:items-end justify-between gap-6">
      <div className="space-y-1">
        <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tighter uppercase leading-none">
          {title}
        </h1>
        <p className="text-mist text-sm lg:text-base font-medium opacity-60 max-w-2xl">
          {description}
        </p>
      </div>
      {actions && (
        <div className="flex items-center gap-3 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
