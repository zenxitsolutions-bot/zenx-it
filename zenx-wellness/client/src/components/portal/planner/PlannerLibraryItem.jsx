import { useDraggable } from '@dnd-kit/core';
import { GripVertical, Plus } from 'lucide-react';
import { RecipeMedia } from '../dietitian/RecipeMedia';
import { ActivityMedia } from '../activities/ActivityMedia';
export function PlannerLibraryItem({ item, kind, selected, disabled, onSelect }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `planner-library-${kind}-${item._id}`, disabled,
    data: { kind, recipeId: kind === 'food' ? item._id : undefined, activity: kind === 'activity' ? item : undefined,
      preview: { title: item.title ?? item.name, mealType: item.mealType ?? item.category, kcal: item.kcal, emoji: kind === 'food' ? item.emoji : '◇' } },
  });
  return <div className={`flex min-w-0 items-center gap-2 rounded-xl border bg-card p-2 shadow-sm ${selected ? 'border-brand ring-1 ring-brand/25' : 'border-line'} ${isDragging ? 'opacity-40' : ''}`}>
    <button type="button" disabled={disabled} className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50" onClick={onSelect} aria-pressed={selected}>
      {kind === 'food' ? <RecipeMedia recipe={item} className="size-11 shrink-0 rounded-lg xl:size-14" /> : <ActivityMedia activity={item} className="size-11 shrink-0 rounded-lg xl:size-14 [&>figcaption]:hidden" />}
      <span className="min-w-0"><strong title={item.title ?? item.name} className="line-clamp-2 text-xs text-forest">{item.title ?? item.name}</strong><span className="mt-1 block text-[10px] text-muted-foreground">{kind === 'food' ? `${item.mealType}${item.kcal ? ` · ${item.kcal} kcal` : ''}` : `${item.category} · ${item.target} ${item.targetType}`}</span></span>
      <Plus className="ml-auto size-3.5 shrink-0 text-brand" aria-hidden="true" />
    </button>
    <button type="button" ref={setNodeRef} {...listeners} {...attributes} disabled={disabled} aria-label={`Drag ${item.title ?? item.name}`} className="grid size-8 shrink-0 touch-none cursor-grab place-items-center rounded-md text-muted-foreground hover:bg-sage focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-30"><GripVertical className="size-4" /></button>
  </div>;
}
