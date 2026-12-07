/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js'],
  collectCoverageFrom: ['src/**/*.ts', '!src/main/**'],
  // Critério de saída da Alfa (Manifesto Cap. VI): cobertura > 80%. O núcleo nasce acima disso.
  coverageThreshold: { global: { branches: 90, functions: 95, lines: 95, statements: 95 } },
};
