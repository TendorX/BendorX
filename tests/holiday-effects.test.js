import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('falling snow is isolated as a common UI module and remains mounted in App', async () => {
  const [app, effect, styles, effectStyles] = await Promise.all([
    read('../src/App.jsx'),
    read('../src/components/common/HolidayEffects.jsx'),
    read('../src/styles.css'),
    read('../src/styles/13-holiday-effects.css'),
  ]);

  assert.match(app, /import HolidayEffects from '\.\/components\/common\/HolidayEffects\.jsx'/);
  assert.match(app, /<HolidayEffects\s*\/>/);
  assert.match(effect, /Array\.from\(\{ length: 30 \}/);
  assert.match(effect, /aria-hidden="true"/);
  assert.match(effect, /holiday-snowflake/);
  assert.match(styles, /@import '\.\/styles\/13-holiday-effects\.css';/);
  assert.doesNotMatch(styles, /holiday-flake-fall|holiday-snowflake|holiday-garland|holiday-santa/);
  assert.match(effectStyles, /pointer-events:none/);
  assert.match(effectStyles, /@keyframes holiday-flake-fall/);
  assert.match(effectStyles, /prefers-reduced-motion:reduce/);
});
