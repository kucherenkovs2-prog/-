import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Офлайн-режим — данные сохраняются локально</span>
    </div>
  );
};
