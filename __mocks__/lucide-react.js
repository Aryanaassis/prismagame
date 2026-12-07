// Universal mock for lucide-react icons for Jest
const React = require('react');

// Proxy-based mock: any named icon export becomes a simple SVG component
const iconProxy = new Proxy({}, {
  get: (target, prop) => {
    // Ensure compatibility with various import styles
    if (prop === '__esModule') return true;
    if (prop === 'default') return iconProxy;
    const name = String(prop);
    const Comp = (props = {}) => React.createElement('svg', { 'data-testid': `${name}-icon`, ...props });
    Comp.displayName = name;
    return Comp;
  },
});

module.exports = iconProxy;