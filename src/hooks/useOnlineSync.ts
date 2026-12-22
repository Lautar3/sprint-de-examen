import { useCallback, useEffect, useRef, useState } from 'react';
import {
  flushOfflineQueue,
  getPendingQueueCount,
  isNavigatorOnline,
} from '../lib/offlineStorage';

export type NetworkSyncStatus = 'online' | 'offline' | 'syncing' | 'synced';

interface UseOnlineSyncOptions {
  userId: string | null;
  onSynced?: () => Promise<void> | void;
}

export function useOnlineSync({ userId, onSynced }: UseOnlineSyncOptions) {
  const [isOnline, setIsOnline] = useState<boolean>(isNavigatorOnline);
  const [syncStatus, setSyncStatus] = useState<NetworkSyncStatus>(() =>
    isNavigatorOnline() ? 'online' : 'offline'
  );
  const [pendingCount, setPendingCount] = useState<number>(() =>
    getPendingQueueCount(userId)
  );

  const syncedBadgeTimerRef = useRef<number | null>(null);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;

  const clearSyncedTimer = useCallback(() => {
    if (syncedBadgeTimerRef.current !== null) {
      window.clearTimeout(syncedBadgeTimerRef.current);
      syncedBadgeTimerRef.current = null;
    }
  }, []);

  const runSync = useCallback(
    async (showSyncedBadgeEvenIfEmpty = false) => {
      if (!isNavigatorOnline()) {
        setIsOnline(false);
        setSyncStatus('offline');
        return;
      }

      setIsOnline(true);
      if (!userId) {
        setPendingCount(0);
        setSyncStatus('online');
        return;
      }

      const beforeCount = getPendingQueueCount(userId);
      setPendingCount(beforeCount);

      if (beforeCount === 0 && !showSyncedBadgeEvenIfEmpty) {
        setSyncStatus('online');
        return;
      }

      setSyncStatus('syncing');
      try {
        const result = await flushOfflineQueue(userId);
        setPendingCount(result.remainingCount);

        if (result.syncedCount > 0 || showSyncedBadgeEvenIfEmpty) {
          await onSyncedRef.current?.();
          setSyncStatus('synced');
          clearSyncedTimer();
          syncedBadgeTimerRef.current = window.setTimeout(() => {
            setSyncStatus(isNavigatorOnline() ? 'online' : 'offline');
          }, 3200);
        } else {
          setSyncStatus('online');
        }
      } catch {
        setSyncStatus(isNavigatorOnline() ? 'online' : 'offline');
      }
    },
    [userId, clearSyncedTimer]
  );

  useEffect(() => {
    setPendingCount(getPendingQueueCount(userId));
    if (userId && isNavigatorOnline() && getPendingQueueCount(userId) > 0) {
      void runSync(false);
    }
  }, [userId, runSync]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void runSync(true);
    };

    const handleOffline = () => {
      clearSyncedTimer();
      setIsOnline(false);
      setSyncStatus('offline');
    };

    const handleQueueChanged = () => {
      setPendingCount(getPendingQueueCount(userId));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('brotea-offline-queue-changed', handleQueueChanged);

    return () => {
      clearSyncedTimer();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(
        'brotea-offline-queue-changed',
        handleQueueChanged
      );
    };
  }, [userId, runSync, clearSyncedTimer]);

  return {
    isOnline,
    syncStatus,
    pendingCount,
    triggerSync: runSync,
  };
}
