import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export const StatCard = ({ title, value, note, icon: Icon, color = "blue", onClick }) => {
  return (
    <div className={`stat-card ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className={`stat-icon ${color}`}>
        {Icon && <Icon size={21} />}
      </div>
      <div className="stat-content">
        <span>{title}</span>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
      <ArrowUpRight className="stat-arrow" size={17} />
    </div>
  );
};

export default StatCard;

