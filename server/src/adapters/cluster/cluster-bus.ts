/**
 * Barramento universal de eventos e controle (spec 038 FR-001; DEC-101):
 * - localClusterBus: 1 processo (custo zero);
 * - ipcClusterBus: multi-core numa máquina via IPC do node:cluster (sem precisar de Redis);
 * - redisClusterBus: multi-servidor horizontal via Redis Pub/Sub.
 */
import type { ClusterBus, ControlMessage } from '../../application/cluster-ports';
import type { OutboxEvent } from '../../application/ports';

type EventHandler = (event: OutboxEvent) => Promise<void> | void;
type ControlHandler = (message: ControlMessage) => Promise<void> | void;

export type IpcEnvelope =
  | { readonly __prismma: 'event'; readonly event: OutboxEvent }
  | { readonly __prismma: 'control'; readonly message: ControlMessage };

export interface IpcEndpoint {
  send?(msg: unknown): boolean;
  on(event: 'message', listener: (msg: unknown) => void): unknown;
  off?(event: 'message', listener: (msg: unknown) => void): unknown;
  removeListener?(event: 'message', listener: (msg: unknown) => void): unknown;
}

export interface RedisPubClient {
  publish(channel: string, message: string): Promise<number>;
}

export interface RedisSubClient {
  subscribe(...channels: string[]): Promise<unknown>;
  unsubscribe(...channels: string[]): Promise<unknown>;
  on(event: 'message', listener: (channel: string, payload: string) => void): unknown;
  off?(event: 'message', listener: (channel: string, payload: string) => void): unknown;
  removeListener?(event: 'message', listener: (channel: string, payload: string) => void): unknown;
}

function makeRegistry() {
  const events = new Set<EventHandler>();
  const controls = new Set<ControlHandler>();
  const emitEvent = async (event: OutboxEvent) => {
    for (const h of events) await h(event);
  };
  const emitControl = async (msg: ControlMessage) => {
    for (const h of controls) await h(msg);
  };
  const onEvent = (h: EventHandler) => {
    events.add(h);
    return () => { events.delete(h); };
  };
  const onControl = (h: ControlHandler) => {
    controls.add(h);
    return () => { controls.delete(h); };
  };
  return { emitEvent, emitControl, onEvent, onControl, clear: () => { events.clear(); controls.clear(); } };
}

/** Processo único: entrega direta em memória. */
export function localClusterBus(): ClusterBus {
  const reg = makeRegistry();
  return {
    publishEvent: (event) => reg.emitEvent(event),
    publishControl: (message) => reg.emitControl(message),
    onEvent: reg.onEvent,
    onControl: reg.onControl,
    close: async () => reg.clear(),
  };
}

export function isIpcEnvelope(msg: unknown): msg is IpcEnvelope {
  return typeof msg === 'object' && msg !== null && '__prismma' in msg;
}

/** Multi-core numa máquina (worker do node:cluster): o processo primário retransmite a todos os workers. */
export function ipcClusterBus(endpoint: IpcEndpoint = process): ClusterBus {
  const reg = makeRegistry();
  const listener = (raw: unknown) => {
    if (!isIpcEnvelope(raw)) return;
    if (raw.__prismma === 'event') void reg.emitEvent(raw.event);
    else if (raw.__prismma === 'control') void reg.emitControl(raw.message);
  };
  endpoint.on('message', listener);
  const detach = () => {
    if (endpoint.off) endpoint.off('message', listener);
    else endpoint.removeListener?.('message', listener);
  };
  return {
    async publishEvent(event) {
      if (endpoint.send) endpoint.send({ __prismma: 'event', event } satisfies IpcEnvelope);
      else await reg.emitEvent(event);
    },
    async publishControl(message) {
      if (endpoint.send) endpoint.send({ __prismma: 'control', message } satisfies IpcEnvelope);
      else await reg.emitControl(message);
    },
    onEvent: reg.onEvent,
    onControl: reg.onControl,
    async close() {
      detach();
      reg.clear();
    },
  };
}

/** Multi-servidor horizontal via Redis Pub/Sub (N servidores × M núcleos compartilhando o mesmo mundo). */
export async function redisClusterBus(pub: RedisPubClient, sub: RedisSubClient, prefix = 'prismma'): Promise<ClusterBus> {
  const eventChannel = `${prefix}:events`;
  const controlChannel = `${prefix}:control`;
  const reg = makeRegistry();
  const listener = (channel: string, payload: string) => {
    try {
      if (channel === eventChannel) void reg.emitEvent(JSON.parse(payload) as OutboxEvent);
      else if (channel === controlChannel) void reg.emitControl(JSON.parse(payload) as ControlMessage);
    } catch {
      // ignora carga malformada no canal
    }
  };
  sub.on('message', listener);
  await sub.subscribe(eventChannel, controlChannel);
  return {
    async publishEvent(event) {
      await pub.publish(eventChannel, JSON.stringify(event));
    },
    async publishControl(message) {
      await pub.publish(controlChannel, JSON.stringify(message));
    },
    onEvent: reg.onEvent,
    onControl: reg.onControl,
    async close() {
      if (sub.off) sub.off('message', listener);
      else sub.removeListener?.('message', listener);
      await sub.unsubscribe(eventChannel, controlChannel);
      reg.clear();
    },
  };
}
