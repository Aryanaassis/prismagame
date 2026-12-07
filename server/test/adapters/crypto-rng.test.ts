import { cryptoRng } from '../../src/adapters/crypto/crypto-rng';

it('cryptoRng produz valores em [0, 1) e variados', () => {
  const values = Array.from({ length: 1000 }, () => cryptoRng.next());
  expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  expect(new Set(values).size).toBeGreaterThan(990);
});
