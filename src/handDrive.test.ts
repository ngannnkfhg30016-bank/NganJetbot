import test from 'node:test';
import assert from 'node:assert/strict';
import { handCommand } from './handDrive';

function fingers(x: number, y: number) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  for (const i of [5, 9, 13, 17]) {
    const offset = (i - 11) * 0.015;
    for (let j = 0; j < 4; j++) {
      points[i + j] = { x: 0.5 + offset * y + x * j * 0.08, y: 0.5 - offset * x + y * j * 0.08 };
    }
  }
  return points;
}

test('hand directions follow the selfie preview, regardless of wrist position', () => {
  assert.equal(handCommand(fingers(0, -1)), 'Tiến');
  assert.equal(handCommand(fingers(0, 1)), 'Lùi');
  assert.equal(handCommand(fingers(-1, 0)), 'Xoay trái');
  assert.equal(handCommand(fingers(1, 0)), 'Xoay phải');
});

test('missing, diagonal and curled fingers stop the robot', () => {
  assert.equal(handCommand(), 'Dừng');
  assert.equal(handCommand(fingers(1, 1)), 'Dừng');
  const fist = fingers(0, 1);
  for (const i of [8, 12, 16, 20]) fist[i] = fist[i - 2];
  assert.equal(handCommand(fist), 'Dừng');
});
