export function capturePlanSave(title, meals, weekEnd) {
  return { title, meals, weekEnd };
}

// Only the submitted snapshot was acknowledged. A later edit is still unsaved even if its
// debounce timer has not fired when the request completes.
export function hasNewPlanEdits(snapshot, title, meals, weekEnd) {
  return snapshot.title.trim() !== title.trim() || snapshot.meals !== meals || snapshot.weekEnd !== weekEnd;
}

export function acknowledgeMealStates(submitted, saved) {
  if (!Array.isArray(saved) || submitted.length !== saved.length) return submitted;
  return submitted.map((meal,index) => ({
    ...meal,
    completed: !!saved[index].completed,
    swapRequested: !!saved[index].swapRequested,
    swapResolvedAt: saved[index].swapResolvedAt ?? null,
    ...(!saved[index].swapRequested ? {
      pendingNotify:false, swapOriginalRecipeId:undefined, swapOriginalCustomTitle:undefined,
      swapOriginalOverride:undefined, swapOriginalTitle:undefined,
    } : {}),
  }));
}
