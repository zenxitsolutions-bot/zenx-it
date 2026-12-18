import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plannerCollisionDetection } from './plannerCollision.js';

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function collisionArgs(targets, pointerCoordinates = { x: 50, y: 50 }) {
  return {
    active: { id: 'recipe-poha' },
    collisionRect: rect(25, 25, 50, 50),
    pointerCoordinates,
    // Use the actual array contract supplied by DndContext, rather than a Map.
    droppableContainers: targets.map(({ id, data = {} }) => ({ id, data: { current: data } })),
    droppableRects: new Map(targets.map(({ id, bounds }) => [id, bounds])),
  };
}

test('dragging a recipe onto an ordinary meal slot returns its target without crashing', () => {
  const args = collisionArgs([{ id: 'monday-lunch', bounds: rect(0, 0, 100, 100) }]);
  assert.deepEqual(plannerCollisionDetection(args).map((hit) => hit.id), ['monday-lunch']);
});

test('requested swap target wins over its containing meal slot', () => {
  const args = collisionArgs([
    { id: 'monday-lunch', bounds: rect(0, 0, 100, 100) },
    { id: 'requested-meal', bounds: rect(0, 0, 100, 100), data: { localId: 'meal-123' } },
  ]);
  const hits = plannerCollisionDetection(args);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'requested-meal');
  assert.equal(hits[0].data.droppableContainer.data.current.localId, 'meal-123');
});

test('pointer outside a slot cannot assign to a neighbouring day under the drag preview', () => {
  const args = collisionArgs([{ id: 'monday-lunch', bounds: rect(0, 0, 100, 100) }], { x: 110, y: 50 });
  assert.deepEqual(plannerCollisionDetection(args), []);
});

test('keyboard dragging still uses rectangle intersection when no pointer coordinates exist', () => {
  const args = collisionArgs([{ id: 'monday-lunch', bounds: rect(0, 0, 100, 100) }], null);
  assert.deepEqual(plannerCollisionDetection(args).map((hit) => hit.id), ['monday-lunch']);
});

test('an empty or unmeasured target list is safe', () => {
  assert.deepEqual(plannerCollisionDetection(collisionArgs([])), []);
  const args = collisionArgs([{ id: 'monday-lunch', bounds: rect(0, 0, 100, 100) }]);
  args.droppableRects.clear();
  assert.deepEqual(plannerCollisionDetection(args), []);
});
