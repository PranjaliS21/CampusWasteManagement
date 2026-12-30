import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingState = ({ message = "Loading campus records..." }) => {
  return (
    <div className="loading-state-container">
      <Loader2 className="spinner" size={32} />
      <p>{message}</p>
    </div>
  );
};

export default LoadingState;

