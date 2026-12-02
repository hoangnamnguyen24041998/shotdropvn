import { Platform } from 'react-native';

type AnalyticsParams = Record<string, string | number | boolean | null | undefined>;

function sanitizeParams(
  params?: AnalyticsParams
): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') {
      out[k] = v.slice(0, 100);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function getFirebaseAnalyticsInstance() {
  try {
    // Lazy-require so JS tests or environments without native Firebase never crash
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-firebase/analytics') as {
      default?: () => {
        logEvent: (
          name: string,
          params?: Record<string, string | number | boolean>
        ) => Promise<void>;
        logScreenView: (params: {
          screen_name: string;
          screen_class: string;
        }) => Promise<void>;
        setUserId: (id: string | null) => Promise<void>;
        setUserProperties: (
          props: Record<string, string | null>
        ) => Promise<void>;
      };
    };
    return typeof mod?.default === 'function' ? mod.default() : null;
  } catch {
    return null;
  }
}

export function logAnalyticsEvent(
  eventName: string,
  params?: AnalyticsParams
): void {
  const client = getFirebaseAnalyticsInstance();
  if (!client) return;
  const cleaned = sanitizeParams({
    platform: Platform.OS,
    ...params,
  });
  void client.logEvent(eventName, cleaned).catch(() => undefined);
}

export function logAnalyticsScreenView(screenName: string): void {
  const client = getFirebaseAnalyticsInstance();
  if (!client) return;
  void client
    .logScreenView({
      screen_name: screenName,
      screen_class: screenName,
    })
    .catch(() => undefined);
}

export function setAnalyticsUser(
  userId: string | null,
  plan?: string | null
): void {
  const client = getFirebaseAnalyticsInstance();
  if (!client) return;
  void client.setUserId(userId).catch(() => undefined);
  if (plan !== undefined) {
    void client
      .setUserProperties({
        plan_tier: plan ?? 'guest',
        app_platform: Platform.OS,
      })
      .catch(() => undefined);
  }
}
