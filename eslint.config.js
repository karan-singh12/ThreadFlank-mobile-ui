// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  // React Compiler advisories stay visible as warnings; CI fails only on errors.
  // `refs` flags the useRef(new Animated.Value()).current pattern that React Native relies on
  {
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
    },
  },
  {
    ignores: ['dist/*', '.expo/*'],
  },
]);
