import { pointerWithin, rectIntersection } from '@dnd-kit/core';

// dnd-kit's collision callbacks receive an array of containers, not the internal
// container map. Each collision already carries its matching container.
export function plannerCollisionDetection(args) {
  if (!args.pointerCoordinates) return rectIntersection(args);
  const hits = pointerWithin(args);
  const swapHit = hits.find((hit) => hit.data?.droppableContainer?.data.current?.localId);
  // A requested swap wins over its containing meal slot. Outside every enabled
  // slot, pointer dragging must not fall back to a neighbour under the preview.
  return swapHit ? [swapHit] : hits;
}
