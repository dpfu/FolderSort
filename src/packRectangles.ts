/*! @license
 * Adapted from https://github.com/mapbox/potpack (ISC License).
 * Copyright (c) 2025, Mapbox
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */
type Box = { id: string; w: number; h: number; x: number; y: number };

/** Deterministic guillotine packing, on copies owned by the layout planner. */
export function packRectangles(boxes: Box[]) {
  let area = 0, maxWidth = 0;
  for (const box of boxes) { area += box.w * box.h; maxWidth = Math.max(maxWidth, box.w); }
  boxes.sort((a, b) => b.h - a.h || b.w - a.w || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const spaces = [{ x: 0, y: 0, w: Math.max(Math.ceil(Math.sqrt(area / .95)), maxWidth), h: Infinity }];
  for (const box of boxes) {
    for (let index = spaces.length - 1; index >= 0; index--) {
      const space = spaces[index];
      if (box.w > space.w || box.h > space.h) continue;
      box.x = space.x; box.y = space.y;
      if (box.w === space.w && box.h === space.h) {
        const last = spaces.pop(); if (last && index < spaces.length) spaces[index] = last;
      } else if (box.h === space.h) {
        space.x += box.w; space.w -= box.w;
      } else if (box.w === space.w) {
        space.y += box.h; space.h -= box.h;
      } else {
        spaces.push({ x: space.x + box.w, y: space.y, w: space.w - box.w, h: box.h });
        space.y += box.h; space.h -= box.h;
      }
      break;
    }
  }
}
