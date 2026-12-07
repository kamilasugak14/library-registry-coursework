/**
 * Конфігурація ESLint: стиль Airbnb (для клієнта – з правилами React і хуків),
 * правила форматування вимкнено на користь Prettier.
 */
module.exports = {
  root: true,
  env: { es2022: true, node: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  extends: ['airbnb-base', 'prettier'],
  ignorePatterns: ['**/dist/**', '**/coverage/**', '**/node_modules/**'],
  rules: {
    'import/extensions': ['error', 'ignorePackages'],
    'import/prefer-default-export': 'off',
    'class-methods-use-this': 'off',
    'max-classes-per-file': 'off',
    'no-use-before-define': ['error', { functions: false }],
    'import/no-extraneous-dependencies': [
      'error',
      { devDependencies: ['**/tests/**', '**/*.config.js', '**/*.config.cjs'] },
    ],
  },
  overrides: [
    {
      files: ['client/**/*.{js,jsx}'],
      env: { browser: true, node: false },
      extends: ['airbnb', 'airbnb/hooks', 'prettier'],
      parserOptions: { ecmaVersion: 2022, sourceType: 'module', ecmaFeatures: { jsx: true } },
      settings: {
        react: { version: '18.3' },
        'import/resolver': { node: { extensions: ['.js', '.jsx'] } },
      },
      rules: {
        'import/extensions': ['error', 'ignorePackages'],
        'import/prefer-default-export': 'off',
        'import/no-extraneous-dependencies': [
          'error',
          { devDependencies: ['**/tests/**', '**/*.config.js'] },
        ],
        // Новий JSX-трансформер React 17+ не потребує імпорту React
        'react/react-in-jsx-scope': 'off',
        'react/jsx-filename-extension': ['error', { extensions: ['.jsx'] }],
        // Типи пропсів описуються в JSDoc; окрема бібліотека prop-types не використовується
        'react/prop-types': 'off',
        'react/require-default-props': 'off',
        'react/function-component-definition': 'off',
        'react/jsx-props-no-spreading': 'off',
        'jsx-a11y/label-has-associated-control': ['error', { assert: 'either' }],
      },
    },
    {
      files: ['**/tests/**'],
      env: { jest: true },
    },
  ],
};
