import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export const ErrorMessage = ({ message = "Failed to load data.", onRetry }) => {
  return (
    <div className="error-message-card">
      <div className="error-icon-box">
        <AlertTriangle size={20} />
      </div>
      <div className="error-text-box">
        <strong>Operation Error</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button className="retry-btn" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
};

export default ErrorMessage;

