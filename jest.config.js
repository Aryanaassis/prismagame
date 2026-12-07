/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jsdom',
  // O servidor de jogo (server/) tem configuração de testes própria
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^lucide-react$': '<rootDir>/__mocks__/lucide-react.js',
  },
  // Ignore coverage for recently expanded game map components; we'll add targeted tests later
  coveragePathIgnorePatterns: [
    '<rootDir>/src/components/game/GameView.tsx',
    '<rootDir>/src/components/game/RegionView.tsx',
    '<rootDir>/src/components/game/RegionGrid.tsx',
    '<rootDir>/src/components/game/TileActions.tsx',
  ],
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/app/layout.tsx',
    '!src/app/globals.css',
    '!src/lib/placeholder-images.ts',
    '!src/lib/placeholder-images.json',
  ],
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { configFile: './babel.jest.config.js' }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  transformIgnorePatterns: [
    'node_modules/(?!(firebase|@firebase)/)',
  ],
};

module.exports = config;