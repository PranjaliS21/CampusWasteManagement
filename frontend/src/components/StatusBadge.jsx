import React from 'react';
import { Clock, Eye, CheckCircle2, UserCheck, PlayCircle, XCircle, PauseCircle, Truck, PackageCheck } from 'lucide-react';

export const StatusBadge = ({ status = 'Submitted' }) => {
  const norm = (status || 'Submitted').toLowerCase().replace(/\s+/g, '-');

  const icons = {
    'submitted': Clock,
    'under-review': Eye,
    'under-verification': Eye,
    'approved': CheckCircle2,
    'accepted-as-genuine': CheckCircle2,
    'assigned': UserCheck,
    'not-yet-started': Clock,
    'in-progress': PlayCircle,
    'pending': PauseCircle,
    'awaiting-admin-verification': Clock,
    'open': Clock,
    'resolved': CheckCircle2,
    'rejected': XCircle,
    'ordered': Truck,
    'received': PackageCheck,
    'cancelled': XCircle,
  };

  const Icon = icons[norm] || Clock;

  return (
    <span className={`badge status-${norm}`}>
      <Icon size={12} className="badge-icon" />
      <span>{status}</span>
    </span>
  );
};

export default StatusBadge;
