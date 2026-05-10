import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="p-6 pb-2 flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-3xl lg:text-4xl font-black text-white tracking-tighter uppercase leading-none">
          {title}
        </h1>
        <p className="text-mist text-xs lg:text-sm font-medium opacity-60 max-w-2xl">
          {description}
        </p>
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
