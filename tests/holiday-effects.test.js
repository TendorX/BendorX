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
  assert.match(effect, /Array\.from\(\{ length: 20 \}/);
  assert.match(effect, /export default memo\(HolidayEffects\)/);
  assert.match(effect, /document\.addEventListener\('visibilitychange'/);
  assert.match(effect, /document\.removeEventListener\('visibilitychange'/);
  assert.match(effect, /aria-hidden="true"/);
  assert.match(effect, /holiday-snowflake/);
  assert.match(styles, /@import '\.\/styles\/13-holiday-effects\.css';/);
  assert.doesNotMatch(styles, /holiday-flake-fall|holiday-snowflake|holiday-garland|holiday-santa/);
  assert.match(effectStyles, /pointer-events:none/);
  assert.match(effectStyles, /animation-play-state:paused/);
  assert.match(effectStyles, /nth-child\(n \+ 13\)\{display:none\}/);
  assert.doesNotMatch(effectStyles, /will-change|drop-shadow|filter:/);
  assert.match(effectStyles, /prefers-reduced-motion:reduce/);
  assert.match(effectStyles, /display:none!important/);
});
