import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
  submessage?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading...',
  submessage,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 text-center rounded-xl border border-[#ECE4F3] bg-white ${className}`}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-8 h-8 text-[#530093] animate-spin mb-3 stroke-[2]" />
      <span className="text-sm font-medium text-[#1C1726]">{message}</span>
      {submessage && (
        <span className="text-xs text-[#5E5870] mt-1">{submessage}</span>
      )}
    </div>
  );
};
