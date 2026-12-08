import type { IncomingMessage } from 'http';
import { clientIp } from '../../src/main/runtime';

const req = (remoteAddress: string, xff?: string) =>
  ({ socket: { remoteAddress }, headers: xff === undefined ? {} : { 'x-forwarded-for': xff } }) as unknown as IncomingMessage;

describe('clientIp do upgrade WebSocket (rito RT04 S-18)', () => {
  it('sem proxy confiável, ignora o X-Forwarded-For', () => {
    expect(clientIp(req('203.0.113.9', '1.2.3.4'), [])).toBe('203.0.113.9');
  });
  it('atrás de proxy confiável, usa o endereço mais à direita que não é proxy', () => {
    expect(clientIp(req('::ffff:127.0.0.1', '1.2.3.4, 198.51.100.7, 127.0.0.1'), ['127.0.0.1'])).toBe('198.51.100.7');
  });
  it('proxy confiável sem cabeçalho: o próprio proxy', () => {
    expect(clientIp(req('127.0.0.1'), ['127.0.0.1'])).toBe('127.0.0.1');
    expect(clientIp(req('127.0.0.1', '127.0.0.1'), ['127.0.0.1'])).toBe('127.0.0.1');
  });
});
