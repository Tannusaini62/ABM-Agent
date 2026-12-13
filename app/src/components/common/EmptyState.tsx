import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  secondaryActionText?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionText,
  onAction,
  secondaryActionText,
  onSecondaryAction,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-[#ECE4F3] bg-white ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] flex items-center justify-center text-[#530093] mb-4">
        <Icon className="w-6 h-6 stroke-[1.75]" />
      </div>
      <h3 className="text-base sm:text-lg font-semibold text-[#1C1726] mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-[#5E5870] max-w-md mb-6 leading-relaxed">
        {description}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {actionText && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="px-4 py-2 text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] active:bg-[#252424] rounded-lg transition-colors whitespace-nowrap shadow-xs"
          >
            {actionText}
          </button>
        )}
        {secondaryActionText && onSecondaryAction && (
          <button
            type="button"
            onClick={onSecondaryAction}
            className="px-4 py-2 text-sm font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] rounded-lg border border-[#ECE4F3] transition-colors whitespace-nowrap"
          >
            {secondaryActionText}
          </button>
        )}
      </div>
    </div>
  );
};
