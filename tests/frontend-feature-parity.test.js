import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('promotion carousel keeps the navigation controls and infinite-loop boundaries', async () => {
  const source = await read('src/features/promotions/components/PromotionCarousel.jsx');

  assert.match(source, /const \[activeIndex, setActiveIndex\] = useState\(0\)/);
  assert.match(source, /const updateActiveIndex = \(trackIndex\)/);
  assert.match(source, /const goToDot = \(dotIndex\)/);
  assert.match(source, /className="promotion-carousel-dots"/);
  assert.match(source, /onClick=\{\(\) => goToDot\(dotIndex\)\}/);
  assert.match(source, /currentIndex === slides\.length \+ 1 \|\| currentIndex === 0/);
});

test('home page preserves separate channel/chat and bot lists', async () => {
  const source = await read('src/features/home/HomePage.jsx');

  assert.match(source, /const \[homeKind, setHomeKind\] = useState\('communities'\)/);
  assert.match(source, /item\.kind === 'bot'/);
  assert.match(source, /className="home-kind-switch"/);
  assert.match(source, /homeKind === 'bots' \? 'Все боты' : 'Каналы \/ чаты'/);
});

test('report submission state is wired through the modular app and always released', async () => {
  const state = await read('src/features/moderation/useReportState.js');
  const action = await read('src/features/moderation/useModerationActions.js');
  const modal = await read('src/features/moderation/ModerationModals.jsx');
  const featureActions = await read('src/features/app/useAppFeatureActions.js');
  const modalProps = await read('src/features/app/appModalProps.js');

  assert.match(state, /useState\(false\).*reportSubmitting|reportSubmitting, setReportSubmitting/);
  assert.match(action, /if \(!details\?\.id \|\| reportSubmitting\) return/);
  assert.match(action, /finally \{\s*setReportSubmitting\(false\);\s*\}/);
  assert.match(modal, /disabled=\{reportSubmitting \|\| \(reportCategory === 'other' && reportReason\.trim\(\)\.length < 3\)\}/);
  assert.match(featureActions, /reportSubmitting: coreState\.reportSubmitting,[\s\S]*?setReportSubmitting: coreState\.setReportSubmitting/);
  assert.match(modalProps, /reportOpen, details, setReportOpen, reportSubmitting, reportMode/);
});
