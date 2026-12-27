import { acceptRandomPreview, commitDraft } from './menuBar';
import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import { mockClipInference } from './clipFixtures';

const board = (page: Page) => page.getByRole('region', { name: 'Sorting board area', exact: true });
const draft = (page: Page) => page.getByRole('region', { name: 'Random image previews', exact: true });
const previews = (page: Page) => board(page).locator('[data-suggestion-preview]');
async function idle(page: Page) {
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  await expect(board(page).locator('.card[data-arriving]')).toHaveCount(0);
}
async function seed(page: Page, total = 24) {
  await mockClipInference(page); await page.goto('/');
  await page.locator('input[accept="image/*"]').setInputFiles(Array.from({ length: total }, (_, i) => ({
    name: `image-${i}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${i % 2 ? 240 : 360}" height="${i % 2 ? 360 : 240}"><rect width="100%" height="100%" fill="${['#b79578','#9db7bf','#b2bd88'][i % 3]}"/><circle cx="120" cy="120" r="64" fill="#456557"/></svg>`),
  })));
  await page.getByRole('button', { name: 'Skip starter', exact: true }).click(); await idle(page);
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const rows = await new Promise<any[]>(resolve => { const request = db.transaction('images').objectStore('images').getAll(); request.onsuccess = () => resolve(request.result); }); db.close();
    return rows.map(({ id, categoryId, boardX, boardY, rootOnBoard, stashOrder, size }) => ({ id, categoryId, boardX, boardY, rootOnBoard, stashOrder, size }));
  });
}
async function camera(page: Page) {
  return board(page).getByTestId('board-root').evaluate(el => {
    const canvas = el.querySelector('[data-testid="board-canvas"]') as HTMLElement, rect = canvas.getBoundingClientRect();
    return { x: rect.x, y: rect.y, transform: canvas.style.transform, scrollX: el.scrollLeft, scrollY: el.scrollTop };
  });
}
async function preview(page: Page) {
  await page.getByRole('button', { name: /^Preview \d+ random images?$/ }).click(); await expect(draft(page)).toBeVisible();
  await expect.poll(() => previews(page).evaluateAll(nodes => nodes.every(el => { const img = el.querySelector('img'); return !!img?.complete && img.naturalWidth > 0; }))).toBe(true);
  await expect(board(page).locator('.board-preview-frame')).toHaveCount(1);
  expect(await board(page).locator('.board-suggestions__previews').evaluate(root => {
    const frame = root.querySelector('.board-preview-frame')!.getBoundingClientRect();
    return [...root.querySelectorAll<HTMLElement>('[data-suggestion-preview]')].every(cell => {
      const photo = cell.querySelector('img')!, box = photo.getBoundingClientRect();
      const scale = Math.min(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
      const width = photo.naturalWidth * scale, height = photo.naturalHeight * scale;
      const left = box.left + (box.width - width) / 2, top = box.top + (box.height - height) / 2;
      return frame.left < left && frame.top < top && frame.right > left + width && frame.bottom > top + height
        && getComputedStyle(cell, '::after').content === 'none';
    });
  })).toBe(true);
  return previews(page).evaluateAll(nodes => nodes.map(el => {
    const node = el as HTMLElement, box = node.getBoundingClientRect(), photo = node.querySelector('img')!.getBoundingClientRect();
    return { id: node.dataset.suggestionPreview!, x: Number.parseFloat(node.style.left), y: Number.parseFloat(node.style.top), box: { x: box.x, y: box.y }, photo: { x: photo.x, y: photo.y, width: photo.width, height: photo.height } };
  }));
}
async function accept(page: Page) { await acceptRandomPreview(page); await idle(page); await expect(draft(page)).toHaveCount(0); await expect(board(page).locator('.board-preview-frame')).toHaveCount(0); }

async function observeLanding(page: Page) {
  await board(page).evaluate(root => {
    const results: any[] = []; (window as any).previewLandings = results;
    const observer = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement) || !node.matches('.board-preview-frame--placed')) continue;
        results.push({ pointerEvents: getComputedStyle(node).pointerEvents, children: node.childElementCount,
          duration: node.getAnimations()[0]?.effect?.getTiming().duration });
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  });
}

test('desktop plus previews without saving; acceptance, minus and Undo preserve exact positions and the camera', async ({ page }) => {
  await seed(page); const initial = await records(page), view = await camera(page), planned = await preview(page);
  expect(planned).toHaveLength(3); expect(await records(page)).toEqual(initial); expect(await camera(page)).toEqual(view);
  await observeLanding(page);
  await accept(page); const saved = await records(page); expect(await camera(page)).toEqual(view);
  expect(await page.evaluate(() => (window as any).previewLandings)).toEqual([{ pointerEvents: 'none', children: 0, duration: 220 }]);
  for (const item of planned) {
    expect(saved.find(row => row.id === item.id)).toMatchObject({ rootOnBoard: true, boardX: item.x, boardY: item.y });
    const card = page.getByTestId('card-' + item.id), photo = (await card.locator('.cardPreview__img').boundingBox())!, box = (await card.boundingBox())!;
    for (const key of ['x','y'] as const) expect(Math.abs(box[key] - item.box[key])).toBeLessThan(.8);
    for (const key of ['x','y','width','height'] as const) expect(Math.abs(photo[key] - item.photo[key])).toBeLessThan(.8);
  }
  const first = planned[0]; await page.getByTestId('card-' + first.id).press('s');
  await page.getByRole('button', { name: 'Remove image from staging', exact: true }).click(); await idle(page);
  await expect(board(page).locator('.card')).toHaveCount(2);
  const removed = (await records(page)).find(row => row.id === first.id); expect(removed).toMatchObject({ rootOnBoard: false, boardX: first.x, boardY: first.y }); expect(removed.size).toBeGreaterThan(0);
  expect(await camera(page)).toEqual(view);
  await page.getByRole('button', { name: 'Undo remove from staging', exact: true }).click(); await idle(page); expect(await records(page)).toEqual(saved); expect(await camera(page)).toEqual(view);
  await page.reload(); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await idle(page); expect(await records(page)).toEqual(saved);
});

test('repeated desktop samples follow the previous row; they never move earlier cards, and a new card can be dragged away', async ({ page }) => {
  await seed(page); let view = await camera(page); let previous = await records(page);
  let latest: Awaited<ReturnType<typeof preview>> = [];
  for (let batch = 0; batch < 3; batch++) {
    const prior = latest;
    latest = await preview(page); expect(await records(page)).toEqual(previous);
    if (prior.length) expect(latest.map(p => [p.x, p.y])).toEqual(prior.map(p => [p.x, p.y + 228]));
    view = await camera(page);
    await accept(page);
    const next = await records(page);
    for (const original of previous.filter(row => row.rootOnBoard)) expect(next.find(row => row.id === original.id)).toEqual(original);
    expect(await camera(page)).toEqual(view); previous = next;
  }
  const staged = previous.filter(row => row.rootOnBoard);
  expect(staged).toHaveLength(9);
  expect(staged.some((image, i) => staged.slice(0, i).some(other => Math.abs(image.boardX - other.boardX) < 172 && Math.abs(image.boardY - other.boardY) < 172))).toBe(false);
  const card = page.getByTestId('card-' + latest[0].id), box = (await card.boundingBox())!;
  await card.press('s'); await page.mouse.move(box.x + 80, box.y + 80); await page.mouse.down(); await page.mouse.move(box.x + 100, box.y - 100, { steps: 15 }); await page.mouse.up(); await idle(page);
  await expect.poll(async () => (await records(page)).find(row => row.id === latest[0].id)?.boardY).not.toBe(previous.find(row => row.id === latest[0].id)!.boardY);
  await idle(page);
  const moved = await records(page); expect(moved.find(row => row.id === latest[0].id)).not.toEqual(previous.find(row => row.id === latest[0].id));
  for (const image of previous.filter(row => row.id !== latest[0].id)) expect(moved.find(row => row.id === image.id)).toEqual(image);
  expect(await camera(page)).toEqual(view);
});

test('quantity, refresh, Escape and exhaustion keep previews distinct and preserve the project until accepted', async ({ page }) => {
  await seed(page, 7); const before = await records(page); const first = await preview(page);
  await draft(page).getByRole('button', { name: 'Try other random images', exact: true }).press('Enter');
  await expect(draft(page).getByRole('button', { name: 'Try other random images', exact: true })).toBeFocused();
  const next = await previews(page).evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.suggestionPreview));
  expect(next).toHaveLength(3); expect(next.every(id => !first.some(item => item.id === id))).toBe(true);
  await draft(page).getByRole('combobox', { name: 'Number of preview images' }).selectOption('1'); await expect(previews(page)).toHaveCount(1);
  expect(await records(page)).toEqual(before); await page.keyboard.press('Escape'); await expect(previews(page)).toHaveCount(0); await expect(board(page).locator('.board-preview-frame')).toHaveCount(0); expect(await records(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Preview 1 random image', exact: true })).toBeFocused();
  await preview(page); await draft(page).getByRole('combobox', { name: 'Number of preview images' }).selectOption('7'); await expect(previews(page)).toHaveCount(7);
  await expect(draft(page).getByRole('button', { name: 'Try other random images', exact: true })).toBeDisabled(); await accept(page);
  await expect(page.getByRole('button', { name: 'No waiting images', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Undo add images', exact: true }).click(); await idle(page); expect(await records(page)).toEqual(before);
});

test('reduced motion accepts a preview without a deal animation or camera changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await seed(page, 6); const view = await camera(page); await preview(page); await observeLanding(page); await accept(page);
  expect(await page.evaluate(() => (window as any).previewLandings)).toEqual([]);
  await expect(board(page).locator('.card')).toHaveCount(3); expect(await camera(page)).toEqual(view);
  expect(await board(page).locator('.card__surface').evaluateAll(nodes => nodes.every(node => node.getAnimations().length === 0))).toBe(true);
});

const samplePoints = (page: Page) => previews(page).evaluateAll(nodes => nodes.map(n => {
  const el = n as HTMLElement;
  return { id: el.dataset.suggestionPreview!, x: parseInt(el.style.left), y: parseInt(el.style.top) };
}));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('dragging a sample, skipping an image and continuing follows the placed group through Undo', async ({page}) => {
  await seed(page);
  const original = await records(page);
  await preview(page);
  const initial = await samplePoints(page);
  const handle = button(page, 'Move sample');
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 15, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 95, box.y + 50, {steps: 8});
  await page.mouse.up();
  await handle.press('Shift+ArrowRight');
  const moved = await samplePoints(page);
  expect(moved).toEqual(initial.map(p => ({ ...p, x: p.x + 110, y: p.y + 40 })));
  await previews(page).nth(1).getByRole('checkbox').uncheck();
  await expect(button(page,'Place 2 here')).toBeEnabled();
  expect(await records(page)).toEqual(original);
  await accept(page);
  const first = await records(page);
  for (const {id,x,y} of [moved[0], moved[2]]) expect(first.find(row=>row.id === id)).toMatchObject({rootOnBoard:true,boardX:x,boardY:y});
  expect(first.find(row=>row.id===moved[1].id)?.rootOnBoard).toBe(false);
  await preview(page);
  const second = await samplePoints(page);
  expect(second[0]).toMatchObject({ x:moved[0].x, y:moved[0].y+228 });
  await accept(page);
  await button(page,'Undo add images').click(); await idle(page);
  expect(await records(page)).toEqual(first);
  await preview(page);
  expect((await samplePoints(page)).map(p=>[p.x,p.y])).toEqual(second.map(p=>[p.x,p.y]));
  await page.keyboard.press('Escape');
  expect(await records(page)).toEqual(first);
});

test('overlap warns before accepting and a different location starts a new row', async ({page}) => {
  await seed(page); await preview(page); await accept(page);
  const before = await records(page);
  await preview(page);
  const grip=button(page, 'Move sample');
  await grip.press('Shift+ArrowUp'); await grip.press('Shift+ArrowUp');
  await expect(button(page, 'Move below')).toBeVisible();
  await expect(button(page,'Place 3 here')).toBeDisabled();
  await button(page, 'Move below').click();
  await expect(button(page,'Place 3 here')).toBeEnabled();
  await page.getByTestId('board-root').evaluate(n=>n.scrollBy(900,0));
  await button(page,'Bring sample here').click();
  const relocated=await samplePoints(page);
  for (const slot of await previews(page).all()) await expect(slot).toBeInViewport({ratio:.99});
  expect(await records(page)).toEqual(before);
  await accept(page);
  await preview(page);
  expect((await samplePoints(page))[0]).toMatchObject({ x:relocated[0].x, y:relocated[0].y+228 });
});

test('on a phone Follow rows keeps the last two samples visible and yields to manual pan', async ({page}) => {
  await page.setViewportSize({width:390,height:844}); await seed(page);
  const start = await camera(page);
  await preview(page);
  expect((await camera(page)).transform).not.toEqual(start.transform);
  await page.keyboard.press('Escape'); await expect.poll(()=>camera(page)).toEqual(start);
  let last: string[] = [], scale = '';
  for(let batch=0;batch<6;batch++) {
    await preview(page);
    const points=await samplePoints(page);
    for(const slot of await previews(page).all()) await expect(slot).toBeInViewport({ratio:.99});
    for(const id of last) await expect(page.getByTestId('card-'+id)).toBeInViewport({ratio:.99});
    if(batch>1) expect((await camera(page)).transform).toEqual(scale);
    last=points.map(p=>p.id); scale=(await camera(page)).transform;
    await accept(page);
  }
  const staged=(await records(page)).filter(r=>r.rootOnBoard);
  expect(new Set(staged.map(r=>[r.boardX,r.boardY].join(','))).size).toBe(18);
  await preview(page);
  await page.getByTestId('board-root').evaluate(n=>n.scrollBy(60,0));
  const navigated=await camera(page);
  await page.keyboard.press('Escape');
  await expect(previews(page)).toHaveCount(0);
  expect(await camera(page)).toEqual(navigated);
});

test('rotating a tablet keeps the preview reachable at the same board coordinates', async ({page}) => {
  await page.setViewportSize({width:1024,height:768});
  await seed(page); await preview(page);
  await button(page, 'Move sample').press('Shift+ArrowRight');
  const original = await samplePoints(page);
  await page.setViewportSize({width:768,height:1024});
  for (const slot of await previews(page).all()) await expect(slot).toBeInViewport({ratio:.99});
  await expect(button(page, 'Place 3 here')).toBeEnabled();
  expect(await samplePoints(page)).toEqual(original);
  await accept(page);
  const saved = await records(page);
  for (const {id,x,y} of original) expect(saved.find(row => row.id === id)).toMatchObject({boardX:x,boardY:y});
});

test('skipping the first image keeps the chosen column across rows and Undo', async ({ page }) => {
  await seed(page);
  await preview(page);
  await button(page, 'Move sample').press('Shift+ArrowRight');
  const [origin] = await samplePoints(page);
  for (let i = 0; i < 3; i++) {
    if (i) await preview(page);
    const [first, ...rest] = await samplePoints(page);
    expect(first).toMatchObject({ x: origin.x, y: origin.y + i * 228 });
    await previews(page).first().getByRole('checkbox').press('Space');
    await expect(button(page, 'Place 2 here')).toBeEnabled();
    await accept(page);
    const saved = await records(page);
    expect(saved.find(row => row.id === first.id)?.rootOnBoard).toBe(false);
    for (const { id, x, y } of rest) expect(saved.find(row => row.id === id)).toMatchObject({ boardX: x, boardY: y });
  }
  await button(page, 'Undo add images').click(); await idle(page);
  await preview(page);
  expect((await samplePoints(page))[0]).toMatchObject({ x: origin.x, y: origin.y + 456 });
});

test('shrinking a large draft restores the opening scale, order and exclusions', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page);
  const before = await records(page);
  await preview(page);
  const initial = await samplePoints(page);
  const count = page.getByRole('combobox', { name: 'Number of preview images' });
  const width = async () => (await previews(page).first().boundingBox())!.width;
  await expect.poll(width).toBeCloseTo(172, 1);
  await count.selectOption('12');
  await previews(page).nth(1).getByRole('checkbox').uncheck();
  await count.selectOption('24');
  await expect(button(page, 'Review 24')).toBeEnabled();
  await expect.poll(width).toBeLessThan(80);
  await count.selectOption('3');
  await expect(button(page, 'Place 2 here')).toBeEnabled();
  await expect.poll(width).toBeCloseTo(172, 1);
  expect(await samplePoints(page)).toEqual(initial);
  await expect(previews(page).nth(1).getByRole('checkbox')).not.toBeChecked();
  await page.keyboard.press('Escape');
  expect(await records(page)).toEqual(before);
});

test('manual zoom during a large preview takes precedence over automatic framing', async ({ page }) => {
  await seed(page); await preview(page);
  const count = page.getByRole('combobox', { name: 'Number of preview images' });
  await count.selectOption('24');
  await expect(previews(page)).toHaveCount(24);
  const automatic = await camera(page);
  const menu = page.locator('.workspace-zoom-menu');
  await menu.locator('summary').click();
  await menu.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(async () => (await camera(page)).transform).not.toBe(automatic.transform);
  const manual = await camera(page);
  await count.selectOption('3');
  await expect(previews(page)).toHaveCount(3);
  expect(await camera(page)).toEqual(manual);
  await page.keyboard.press('Escape');
  await expect(previews(page)).toHaveCount(0);
  expect(await camera(page)).toEqual(manual);
});

test('the sample handle stays under the pointer when crossing the left docking threshold', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page); await preview(page);
  const root = page.getByTestId('board-root'), grip = button(page, 'Move sample');
  const left = (await root.boundingBox())!.x;
  const tile = previews(page).first();
  const x = (await tile.boundingBox())!.x;
  await root.evaluate((el, dx) => el.scrollBy(dx, 0), x - left - 175);
  await expect.poll(async () => (await tile.boundingBox())!.x).toBeCloseTo(left + 175, 0);
  const start = (await grip.boundingBox())!;
  const px = start.x + start.width / 2, py = start.y + start.height / 2;
  await page.mouse.move(px, py); await page.mouse.down();
  for (const dx of [-40, -60, 0, -60]) {
    await page.mouse.move(px + dx, py, { steps: 4 });
    await expect.poll(async () => (await tile.boundingBox())!.x).toBeCloseTo(left + 175 + dx, 0);
    const box = (await grip.boundingBox())!;
    expect(box.y).toBeCloseTo(start.y, 0);
    expect(px + dx).toBeGreaterThan(box.x);
    expect(px + dx).toBeLessThan(box.x + box.width);
  }
  await page.mouse.up();
  await expect.poll(async () => (await grip.boundingBox())!.y).toBeLessThan(start.y);
  await expect(button(page, 'Place 3 here')).toBeEnabled();
  expect((await records(page)).filter(row => row.rootOnBoard)).toHaveLength(0);
});

test('related images clear the row, guard intentional overlap and preserve every original position', async ({page}) => {
  await seed(page);
  const original = await preview(page);
  await accept(page);
  const before = await records(page);
  await page.getByTestId('card-' + original[0].id).click();
  await button(page, 'Show related image suggestions').click();
  const panel = page.getByRole('region', { name: 'Similar image suggestions', exact: true });
  await panel.getByLabel('Suggestion method').selectOption('color');
  await expect(previews(page)).toHaveCount(3);
  await expect(panel).toHaveAttribute('aria-busy','false');
  const shifted = await samplePoints(page);
  expect(shifted.map(p => [p.x, p.y])).toEqual(original.map(p => [p.x, p.y + 196]));
  const grip = button(page, 'Move suggestions');
  await expect(grip).toBeEnabled();
  await grip.focus();
  await grip.press('Shift+ArrowUp');
  await expect.poll(async () => (await samplePoints(page))[0].y).toBe(shifted[0].y - 30);
  const allow = panel.getByLabel('Allow overlap');
  const add = panel.getByRole('button', { name: /^(Add|Review) 3$/ });
  await expect(add).toBeDisabled();
  await allow.check();
  await expect(add).toBeEnabled();
  await grip.press('ArrowUp');
  await expect(allow).not.toBeChecked();
  await button(page, 'Move below').click();
  expect(await samplePoints(page)).toEqual(shifted);
  await commitDraft(page, panel); await idle(page);
  const saved = await records(page);
  for (const p of [...original, ...shifted])
    expect(saved.find(row => row.id === p.id)).toMatchObject({ boardX: p.x, boardY: p.y, rootOnBoard: true });
  await button(page, 'Undo add images').click(); await idle(page);
  expect(await records(page)).toEqual(before);
});

test('offscreen Undo and Show selection reveal only the restored group and return to the previous view', async ({page}) => {
  await seed(page);
  const original = await preview(page);
  await accept(page);
  const before = await records(page);
  await expect(page.locator('.workspace-board-status')).toContainText('Saved in this browser');
  await button(page,'Arrange').click(); await button(page,'Arrange in a column').click(); await idle(page);
  await expect(button(page,'Undo arrangement')).toBeEnabled();
  const root = page.getByTestId('board-root');
  const first = page.getByTestId('card-' + original[0].id);
  await root.evaluate(n => n.scrollBy(0, 1600));
  await expect(first).not.toBeInViewport();
  const away = await camera(page);
  await button(page, 'Undo arrangement').click(); await idle(page);
  for (const p of original) await expect(page.getByTestId('card-' + p.id)).toBeInViewport({ ratio: .99 });
  const toolbar = await button(page, 'Find similar (3)').boundingBox();
  expect((await first.boundingBox())!.y).toBeGreaterThanOrEqual(toolbar!.y + toolbar!.height);
  expect((await camera(page)).transform).toEqual(away.transform);
  await button(page,'Back to previous view').click();
  await expect.poll(() => camera(page)).toEqual(away);
  await button(page,'Show selection').click();
  for (const p of original) await expect(page.getByTestId('card-' + p.id)).toBeInViewport({ ratio: .99 });
  await expect(button(page,'Undo add images')).toBeEnabled();
  expect(await records(page)).toEqual(before);
});
