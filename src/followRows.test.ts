import { expect, it } from 'vitest';
import { relatedRow, clearRow, footprint, overlaps, previousRow, rowCamera, translateSlots } from './followRows';
import { placeAnchoredBatch } from './imageIntakeLayout';

const first = placeAnchoredBatch(['a','b','c'], {x: 400, y: 200});
const next = placeAnchoredBatch(['d','e','f'], {x: 400, y: 428});

it('follows translated groups and ignores an undone sample or a single detached member', () => {
  const row = { left: 400, moves: first };
  const moved = translateSlots(first, {x:355,y:250});
  const positions = new Map(moved.map(p => [p.id, p]));
  expect(previousRow([row, {left:400, moves:next}], positions)).toEqual({left:355, bottom:422, points:moved});
  positions.clear();
  first.forEach(p => positions.set(p.id, p));
  positions.set('c', {...first[2], x:7420});
  expect(previousRow([row], positions)?.points).toEqual(first.slice(0,2));
  expect(previousRow([row], new Map())).toBeUndefined();
});

it('keeps the first column after a skip, including when the retained group moves', () => {
  const moves = first.slice(1);
  const history = [{ left: first[0].x, moves }];
  const positions = new Map(moves.map(p => [p.id, p]));
  expect(previousRow(history, positions)).toEqual({ left: 400, bottom: 372, points: moves });
  const shifted = translateSlots(moves, { x: moves[0].x + 80, y: 210 });
  shifted.forEach(p => positions.set(p.id, p));
  expect(previousRow(history, positions)).toEqual({ left: 480, bottom: 382, points: shifted });
  positions.delete('c');
  positions.set('b', { ...moves[0], x: 10 });
  expect(previousRow(history, positions)?.left).toBe(0);
});

it('moves a sample around a folder as one block and keeps the chosen column', () => {
  const folder = {x:600,y:340,width:320,height:185};
  const image = {x:650,y:565,width:172,height:172};
  const start = clearRow(footprint(next), [image,folder,{ ...folder,x:1000,y:610 }]);
  expect(start).toEqual({x:400,y:761});
  const after = translateSlots(next,start);
  for (const p of after) expect(overlaps(p,folder)||overlaps(p,image)).toBe(false);
  expect(after.map(p=>p.x)).toEqual(next.map(p=>p.x));
});

it('clamps the complete draft and preserves offsets and exclusions at world edges', () => {
  const grid = placeAnchoredBatch(['a','b','c','d'],{x:99999,y:100000});
  expect(grid[2].x).toBe(100000);
  expect(grid[3].y).toBe(100000);
  const moved = translateSlots(grid.map((slot,i)=>({...slot,included:i!==1})),{x:-400,y:-200});
  expect(moved.map(p=>[p.x,p.y,p.included])).toEqual([[0,0,true],[184,0,false],[368,0,true],[0,184,true]]);
});

it('leaves a fitting view in place, pans at the same scale, then zooms out only to fit the last two rows', () => {
  const frame={width:1100,height:800,right:0,top:50,bottom:80};
  const start={x:650,y:420,zoom:1};
  expect(rowCamera(start,frame,next,first)).toEqual(start);
  const far=translateSlots(next,{x:400,y:850});
  const view=rowCamera(start,frame,far,next);
  expect(view.zoom).toBe(1);
  expect(view.y).toBeGreaterThan(start.y);
  const phone={width:390,height:720,right:44,top:54,bottom:70};
  const narrow=rowCamera(start,phone,next,first);
  expect(narrow.zoom).toBeCloseTo((390-44-32)/540);
  const later=rowCamera(narrow,phone,far,next);
  expect(later.zoom).toBe(narrow.zoom);
  for (const p of [...far,...next]) {
    expect((p.x-later.x)*later.zoom+195).toBeGreaterThanOrEqual(15);
    expect((p.y+172-later.y)*later.zoom+360).toBeLessThanOrEqual(635);
  }
  expect(rowCamera({...start, zoom:.2},phone,next,first).zoom).toBe(.2);
});

it('keeps clear related drafts beside the reference and moves blocked groups below in one piece', () => {
  const example = { x: 200, y: 120 };
  const draft = placeAnchoredBatch(['one','two','three'], { x: 436, y: 120 });
  const neighbor = { x: 384, y: 120, width: 172, height: 172 };
  const folder = { x: 240, y: 316, width: 256, height: 207 };
  expect(relatedRow(draft, [folder], example)).toBe(draft);
  expect(relatedRow(draft, [neighbor,folder], example)).toEqual([
    { id: 'one', x: 200, y: 547 }, { id: 'two', x: 384, y: 547 }, { id: 'three', x: 568, y: 547 },
  ]);
  expect(relatedRow(draft, [neighbor])[0]).toMatchObject({ x: 436, y: 316 });
});
