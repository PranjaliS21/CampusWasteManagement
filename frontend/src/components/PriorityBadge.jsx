import React from 'react';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';

export const PriorityBadge = ({ priority = 'Moderate', size = 'normal' }) => {
  const p = (priority || 'Moderate').toLowerCase();

  const icons = {
    critical: AlertCircle,
    high: AlertTriangle,
    moderate: Info,
    medium: Info,
    low: CheckCircle2
  };

  const Icon = icons[p] || Info;
  const classPrio = p === 'moderate' ? 'medium' : p;

  return (
    <span className={`badge priority-${classPrio} badge-${size}`}>
      <Icon size={12} className="badge-icon" />
      <span>{priority}</span>
    </span>
  );
};

export default PriorityBadge;
