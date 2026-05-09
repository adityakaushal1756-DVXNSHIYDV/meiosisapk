import React from 'react';
import { Brain, Lock, HardDrive, Zap, Search } from 'lucide-react';
import { clsx } from 'clsx';
import { useStore } from '../store/useStore';
import { StatusDot, Button } from './ui';

interface HeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export function Header({ title, subtitle, icon, actions }: HeaderProps) {
  return null;
}

function StatusItem({ dot, icon, label }: { dot?: 'green' | 'blue'; icon?: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-muted font-medium">
      {dot ? <StatusDot color={dot} /> : <span className="opacity-50">{icon}</span>}
      <span>{label}</span>
    </div>
  );
}
