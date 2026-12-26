import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import { mockClipInference } from './clipFixtures';
import { commitDraft } from './menuBar';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const board = (page: Page) => page.getByTestId('board-root');
const picker = (page: Page) => page.getByRole('dialog');
const cards = (page: Page) => board(page).locator('.card');
const preview = (page: Page) => page.getByRole('region', { name: 'Similar image suggestions', exact: true });
const slots = (page: Page) => page.locator('[data-suggestion-preview]');
const camera = (page: Page) => board(page).evaluate(node => [node.scrollLeft, node.scrollTop]);
const idle = async (page: Page) => {
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  await expect(board(page).locator('.card[data-arriving]')).toHaveCount(0);
};

async function seed(page: Page, count = 18) {
  await mockClipInference(page);
  await page.goto('/');
  const palette = ['#d22626', '#2168ce', '#d22626', '#2168ce'];
  await page.locator('input[accept="image/*"]').setInputFiles(Array.from({ length: count }, (_, i) => ({
    name: 'sample-' + i + '.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="${palette[i] || '#6eb532'}"/></svg>`),
  })));
  await expect(button(page, 'Choose an image')).toBeVisible();
  await idle(page);
}
async function pick(page: Page, ...indices: number[]) {
  await button(page, indices.length > 1 ? 'Browse all' : 'Choose an image').click();
  if (indices.length === 1) await picker(page).getByRole('searchbox').fill('sample-' + indices[0] + '.svg');
  for (const i of indices) await picker(page).getByRole('button', { name: 'sample-' + i + '.svg', exact: true }).click();
  await button(page, 'Add ' + indices.length + ' to Staging').click();
  await idle(page);
  await expect(cards(page)).toHaveCount(indices.length);
}

for (const width of [390, 1280]) test('three entry points remain available at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await seed(page, 55);
  await page.screenshot({path:test.info().outputPath('start.png')});
  await button(page, 'Browse all').click();
  await button(page, 'Next page').click();
  await expect(picker(page).locator('[aria-pressed]')).toHaveCount(7);
  await picker(page).getByRole('searchbox').fill('sample-52.');
  await button(page, 'sample-52.svg').click();
  await page.keyboard.press('Escape');
  await expect(cards(page)).toHaveCount(0);
  await pick(page, 0);
  await expect(cards(page)).toHaveAttribute('aria-label', /sample-0\.svg/);
  const position = await camera(page);
  await button(page, 'Add images').click();
  await page.screenshot({path:test.info().outputPath('menu.png')});
  await button(page, 'Choose an image').click();
  await picker(page).getByRole('searchbox').fill('sample-0.');
  await expect(picker(page)).toContainText('No matching images');
  await button(page, 'Cancel').click();
  await button(page, 'Add images').click();
  await button(page, 'Browse all').click();
  await picker(page).getByRole('searchbox').fill('sample-0.');
  await expect(picker(page).getByRole('button', {name:/sample-0.svg/})).toBeDisabled();
  await button(page, 'Cancel').click();
  await button(page, 'Add images').click();
  await button(page, 'Random sample').click();
  await expect(slots(page)).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(slots(page)).toHaveCount(0);
  expect(await camera(page)).toEqual(position);
  await button(page, 'Undo add images').click();
  await expect(cards(page)).toHaveCount(0);
  await page.reload();
  await button(page, 'Open sorting workspace').click();
  await expect(button(page, 'Add images')).toBeVisible();
  await expect(page.getByRole('region', {name:'Start sorting'})).toHaveCount(0);
});

for (const method of ['color', 'clip']) test('explicit multi-example ' + method + ' search and Undo', async ({page}) => {
  await seed(page);
  await pick(page, 0, 1);
  await expect(slots(page)).toHaveCount(0);
  await button(page, 'Find similar (2)').click();
  await preview(page).getByRole('combobox', {name:'Suggestion method'}).selectOption(method);
  await expect(slots(page)).toHaveCount(3);
  await expect(preview(page)).toHaveAttribute('aria-busy','false');
  if (method === 'color') {
    const names = await slots(page).evaluateAll(items => items.map(item => item.getAttribute('title')));
    expect(names.slice(0, 2).sort()).toEqual(['sample-2.svg', 'sample-3.svg']);
  }
  await commitDraft(page, preview(page));
  await idle(page);
  await expect(cards(page)).toHaveCount(5);
  await button(page, 'Undo add images').click();
  await expect(cards(page)).toHaveCount(2);
  for (const index of [0, 1]) await expect(cards(page).and(page.getByRole('group', {name:new RegExp('sample-' + index + '.svg')}))).toHaveCount(1);
});

test('pan reveals the right edge, restores on Escape and yields to manual navigation', async ({page}) => {
  await page.setViewportSize({ width:1280, height:720 });
  await seed(page);
  await pick(page, 0);
  const rect = (await cards(page).boundingBox())!, bounds = (await board(page).boundingBox())!;
  await page.mouse.move(rect.x + rect.width/2, rect.y + rect.height/2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - rect.width/2 - 8, bounds.y + bounds.height/2, {steps:12});
  await page.mouse.up();
  await idle(page);
  const start = await camera(page);
  const open = async () => {
    await button(page,'Show related image suggestions').click();
    await expect(slots(page)).toHaveCount(3);
    await expect.poll(async () => (await camera(page))[0]).toBeGreaterThan(start[0]);
    for (const box of await slots(page).getByRole('checkbox').all()) await box.click({trial:true});
    await expect(cards(page)).toBeInViewport({ ratio:.99 });
  };
  await open();
  await page.screenshot({path:test.info().outputPath('pan.png')});
  await page.keyboard.press('Escape');
  await expect.poll(() => camera(page)).toEqual(start);
  await open();
  await board(page).evaluate(el=>el.scrollBy(40,0));
  const moved = await camera(page);
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
  expect(await camera(page)).toEqual(moved);
});

test('a crowded random batch shares exclusions with review and forgets them after dismissal', async ({page}) => {
  await page.setViewportSize({width:640,height:360});
  await seed(page,12);
  await page.getByRole('spinbutton',{name:'Number of random images'}).fill('12');
  await button(page,'Random sample').click();
  await button(page,'Review 12').click();
  const first = picker(page).locator('[aria-pressed]').first();
  const excluded = await first.getAttribute('title');
  const filename = first.getByText(excluded!, { exact: true });
  await expect(filename).toBeVisible();
  expect(await filename.evaluate(node => node.clientHeight >= node.scrollHeight)).toBe(true);
  await first.click();
  await expect(button(page,'Add 11 to Staging')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(slots(page).getByRole('checkbox').first()).not.toBeChecked();
  await button(page,'Review 12').click();
  await expect(first).toHaveAttribute('aria-pressed','false');
  await button(page,'Add 11 to Staging').click();
  await idle(page);
  await expect(cards(page)).toHaveCount(11);
  await button(page,'Preview 1 random image').click();
  await expect(slots(page)).toHaveAttribute('title',excluded!);
  await expect(slots(page).getByRole('checkbox')).toBeChecked();
  await page.keyboard.press('Escape');
  await button(page,'Undo add images').click();
  await expect(cards(page)).toHaveCount(0);
});

test('choosing a second example keeps the first visible and in place', async ({page}) => {
  await seed(page);
  await pick(page, 0);
  const first = cards(page).first();
  const before = (await first.boundingBox())!;
  await button(page, 'Add images').click();
  await button(page, 'Choose an image').click();
  await button(page, 'sample-1.svg').click();
  await button(page, 'Add 1 to Staging').click();
  await idle(page);
  await expect(cards(page)).toHaveCount(2);
  const original = board(page).getByRole('group', {name:/Card: sample-0.svg/});
  const next = board(page).getByRole('group', {name:/Card: sample-1.svg/});
  await expect(next).toBeInViewport({ratio:.999});
  expect(await original.boundingBox()).toEqual(before);
  const after = (await next.boundingBox())!;
  expect(Math.abs(after.x - before.x) >= before.width || Math.abs(after.y - before.y) >= before.height).toBe(true);
  await button(page, 'Undo add images').click();
  await expect(cards(page)).toHaveCount(1);
  expect(await original.boundingBox()).toEqual(before);
});
