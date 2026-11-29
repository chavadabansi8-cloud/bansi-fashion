import axios from 'axios';
import { API } from '../config/api';

const QUEUE_KEY = 'bf_offline_work_queue';

export const getOfflineQueue = () => {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveOfflineQueue = (queue) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.warn('Failed to save offline queue:', err);
  }
};

export const enqueueWorkEntry = (payload) => {
  const queue = getOfflineQueue();
  const tempId = `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const item = {
    ...payload,
    _id: tempId,
    tempId,
    isOfflinePending: true,
    queuedAt: new Date().toISOString()
  };
  saveOfflineQueue([item, ...queue]);
  return item;
};

export const syncOfflineQueue = async (token) => {
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { syncedEntries: [], remainingCount: getOfflineQueue().length };
  }

  const queue = getOfflineQueue();
  if (queue.length === 0) {
    return { syncedEntries: [], remainingCount: 0 };
  }

  const syncedEntries = [];
  const failedItems = [];

  for (const item of queue) {
    try {
      const { _id, tempId, isOfflinePending, queuedAt, ...apiPayload } = item;
      const res = await axios.post(`${API}/work/add`, apiPayload, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 20000
      });
      if (res.data?.entry) {
        syncedEntries.push({
          tempId: tempId || _id,
          entry: res.data.entry
        });
      }
    } catch (err) {
      // Keep item if network error or server unreachable
      if (!err.response || err.response.status >= 500) {
        failedItems.push(item);
      }
    }
  }

  saveOfflineQueue(failedItems);
  return { syncedEntries, remainingCount: failedItems.length };
};
