import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'out-tsc/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
