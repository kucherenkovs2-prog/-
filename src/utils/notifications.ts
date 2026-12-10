export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

const SENT_LOG_KEY = 'nutrilife_notif_sent_v1';

export function getNotificationStatus(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationPermissionState;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result as NotificationPermissionState;
  } catch {
    return Notification.permission as NotificationPermissionState;
  }
}

export async function sendPhoneNotification(
  title: string,
  body: string,
  tag?: string,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
    tag: tag || `nutricalc-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export function wasNotificationSentToday(slotKey: string): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_LOG_KEY) || '{}') as Record<string, boolean>;
    return !!raw[slotKey];
  } catch {
    return false;
  }
}

export function markNotificationSentToday(slotKey: string): void {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_LOG_KEY) || '{}') as Record<string, boolean>;
    const todayPrefix = slotKey.slice(0, 10);
    const cleaned: Record<string, boolean> = {};
    for (const k of Object.keys(raw)) {
      if (k.startsWith(todayPrefix)) cleaned[k] = true;
    }
    cleaned[slotKey] = true;
    localStorage.setItem(SENT_LOG_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
}
