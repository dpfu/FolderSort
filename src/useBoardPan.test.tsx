/** @vitest-environment jsdom */
import * as React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useBoardPan } from './useBoardPan';

afterEach(cleanup);
function Harness() {
  const boardRef = React.useRef<HTMLDivElement>(null);
  const pan = useBoardPan({ enabled: true, setup: true, boardRef, onPanEnd: vi.fn() });
  return <div ref={boardRef} {...pan.handlers} data-testid="board" data-hand={pan.handMode}>
    <div className="card" tabIndex={0}>Photo</div><button>Native button</button><input aria-label="Name" />
  </div>;
}

it.each([{ key: 'Escape' }, { key: 'Meta', metaKey: true }])('recovers hand mode with $key and ignores held-key repeats until a fresh press', command => {
  render(<Harness />); const photo = screen.getByText('Photo'), board = screen.getByTestId('board');
  fireEvent.keyDown(photo, { key: ' ', code: 'Space' }); expect(board.dataset.hand).toBe('true');
  fireEvent.keyDown(photo, command); expect(board.dataset.hand).toBe('false');
  // A swallowed Space keyup may leave OS repeat events arriving after recovery.
  expect(fireEvent.keyDown(photo, { key: ' ', code: 'Space', repeat: true })).toBe(false);
  expect(board.dataset.hand).toBe('false');
  fireEvent.keyUp(photo, { key: ' ', code: 'Space' }); fireEvent.keyDown(photo, { key: ' ', code: 'Space' });
  expect(board.dataset.hand).toBe('true'); fireEvent.blur(window); expect(board.dataset.hand).toBe('false');
});

it('keeps Space native in text fields and ordinary buttons', () => {
  render(<Harness />);
  for (const target of [screen.getByRole('button'), screen.getByRole('textbox')]) {
    expect(fireEvent.keyDown(target, { key: ' ', code: 'Space' })).toBe(true);
    expect(screen.getByTestId('board').dataset.hand).toBe('false');
  }
});
