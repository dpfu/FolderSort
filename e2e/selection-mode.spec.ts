import { test, expect } from './persistentFixtures';

test('Select mode lassos without Shift, Space still pans, and Escape restores image dragging', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[accept="image/*"]').setInputFiles(Array.from({ length: 4 }, (_, i) => ({ name: `select-${i}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#a9bda2"/></svg>') })));
  await page.getByRole('button', { name: 'Add 3 images', exact: true }).click();
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  const board = page.getByTestId('board-root'), cards = board.locator('.card');
  await expect(cards).toHaveCount(3); await expect(board.locator('.card[data-arriving]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const select = page.getByRole('button', { name: 'Select multiple images and folders', exact: true }); await select.click(); await expect(select).toHaveAttribute('aria-pressed', 'true');
  const boxes = await cards.evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom }; }));
  const start = { x: Math.min(...boxes.map(box => box.x)) - 8, y: Math.min(...boxes.map(box => box.y)) - 8 };
  const end = { x: Math.max(...boxes.map(box => box.right)) + 8, y: Math.max(...boxes.map(box => box.bottom)) + 8 };
  const scroll = await board.evaluate(el => ({ x: el.scrollLeft, y: el.scrollTop }));
  await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y, { steps: 12 });
  await expect(board.locator('.boardLasso')).toBeVisible(); await page.mouse.up();
  await expect(board.locator('.card.isSelected')).toHaveCount(3);
  expect(await board.evaluate(el => ({ x: el.scrollLeft, y: el.scrollTop }))).toEqual(scroll);
  // Space owns a temporary pan even while the lasso tool remains active.
  await board.focus(); await page.keyboard.down('Space'); await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x + 30, start.y + 20, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Space');
  expect(await board.evaluate(el => ({ x: el.scrollLeft, y: el.scrollTop }))).not.toEqual(scroll);
  await page.keyboard.press('Escape'); await expect(select).toHaveAttribute('aria-pressed', 'false');
  const box = (await cards.first().boundingBox())!, point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y); await page.mouse.down(); await page.mouse.move(point.x - 35, point.y - 30, { steps: 8 });
  await expect(page.locator('.sorting-workspace__drag-ghost')).toBeVisible(); await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Undo image move', exact: true })).toBeEnabled();
});
