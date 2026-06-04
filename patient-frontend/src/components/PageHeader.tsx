import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
  rowOnMobile?: boolean;
  onTitleClick?: () => void;
}

export function PageHeader({ title, description, actions, rowOnMobile, onTitleClick }: PageHeaderProps) {
  return (
    <div className={`px-6 pt-0 pb-2 flex ${rowOnMobile ? 'flex-row items-start' : 'flex-col md:flex-row md:items-end'} justify-between gap-4`}>
      <div className={`space-y-1 ${rowOnMobile ? 'flex-1 min-w-0' : ''}`}>
        <h1 
          className={`text-3xl lg:text-4xl font-black text-white tracking-tighter uppercase leading-none ${
            onTitleClick ? 'cursor-pointer hover:opacity-80 transition-opacity flex items-center gap-2' : ''
          }`}
          onClick={onTitleClick}
        >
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
