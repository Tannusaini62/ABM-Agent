import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';

export const MicDiagnostic: React.FC = () => {
  const [status, setStatus] = useState<'prompting' | 'granted' | 'denied' | 'not-supported'>('prompting');

  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('not-supported');
      return;
    }
    
    // Attempt to check permission status
    if (navigator.permissions && (navigator.permissions as any).query) {
      (navigator.permissions as any).query({ name: 'microphone' as PermissionName }).then((result: PermissionStatus) => {
        setStatus(result.state as any);
        result.onchange = () => setStatus(result.state as any);
      }).catch(() => setStatus('prompting'));
    }
  }, []);

  const getStatusDisplay = () => {
    switch (status) {
      case 'granted':
        return { color: 'text-emerald-500', icon: <CheckCircle2 className="w-4 h-4" />, label: 'Mic Available' };
      case 'denied':
        return { color: 'text-red-500', icon: <ShieldAlert className="w-4 h-4" />, label: 'Mic Blocked' };
      case 'not-supported':
        return { color: 'text-gray-500', icon: <AlertCircle className="w-4 h-4" />, label: 'Not Supported' };
      default:
        return { color: 'text-amber-500', icon: <AlertCircle className="w-4 h-4" />, label: 'Mic Check' };
    }
  };

  const display = getStatusDisplay();

  return (
    <div className={`flex items-center gap-2 text-xs font-bold ${display.color} px-2 py-1 rounded-lg bg-white/50 border border-current`}>
      {display.icon}
      <span>{display.label}</span>
    </div>
  );
};
