/** Babel SÓ para o Jest (babel-jest, via jest.config.js). Fora da raiz de propósito: um babel.config.js na raiz faz o Next desligar o SWC e compilar com Babel, o que quebrou o middleware (sintaxe import attributes do próprio Next) e diverge do build de produção. */
module.exports = {
  presets: [
    '@babel/preset-env',
    '@babel/preset-typescript',
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
  plugins: [
    'styled-jsx/babel'
  ]
};