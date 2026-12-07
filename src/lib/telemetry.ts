// Minimal telemetry utility for client-side action instrumentation.
// Designed to be safe in Next.js client components.

export type TelemetryEvent = {
  name: string;
  ts: number;
  properties?: Record<string, any>;
};

let buffer: TelemetryEvent[] = [];

export function trackEvent(name: string, properties?: Record<string, any>) {
  const evt: TelemetryEvent = { name, ts: Date.now(), properties };
  buffer.push(evt);
  // For now, log to console; future: POST to /api/telemetry or external sink.
  if (typeof window !== 'undefined') {
    // eslint-disable-next-line no-console
    console.debug('[telemetry]', name, properties ?? {});
  }
}

export function flushTelemetry(): TelemetryEvent[] {
  const out = buffer.slice();
  buffer = [];
  return out;
}