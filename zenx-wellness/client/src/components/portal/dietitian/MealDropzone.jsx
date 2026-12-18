import { memo, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const RecipeSlotSelect = memo(function RecipeSlotSelect({ recipe, recipes, onAssign, readOnly }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const matching = recipes.filter((item) => item.title.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Select
      value={recipe?._id ?? ''}
      onValueChange={onAssign}
      disabled={readOnly}
      open={open}
      onOpenChange={setOpen}
    >
      <SelectTrigger
        className={cn(
          'h-auto min-h-[37px] w-full justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-normal transition-colors',
          recipe ? 'border-sage bg-sage/60 text-forest' : 'border-dashed border-line bg-cream text-muted-foreground'
        )}
      >
        <SelectValue placeholder="Drop a recipe here">
          {recipe ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <span>{recipe.emoji}</span>
              <span className="truncate font-semibold">{recipe.title}</span>
            </span>
          ) : undefined}
        </SelectValue>
      </SelectTrigger>
      {open ? (
        <SelectContent position="popper" align="start" className="max-h-80" onCloseAutoFocus={() => setSearch('')}>
          <div className="sticky top-0 z-10 bg-card p-2"><input aria-label="Search replacement food" placeholder="Search foods…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="h-10 w-full rounded-lg border border-line px-3 text-sm" /></div>
          {matching.slice(0,60).map((item) => (
            <SelectItem key={item._id} value={item._id}>
              {item.emoji} {item.title}
            </SelectItem>
          ))}
          {!matching.length && <p className="p-3 text-sm text-muted-foreground">No matching foods.</p>}
          {matching.length>60 && <p className="p-2 text-xs text-muted-foreground">Search to narrow {matching.length} foods.</p>}
        </SelectContent>
      ) : null}
    </Select>
  );
});

export function MealDropzone({ id, recipe, recipes, onAssign, readOnly = false }) {
  const { isOver, setNodeRef } = useDroppable({ id, disabled: readOnly });

  return (
    <div
      ref={setNodeRef}
      className={cn('min-w-0 rounded-lg', isOver && 'ring-2 ring-sage-deep ring-offset-1')}
    >
      <RecipeSlotSelect recipe={recipe} recipes={recipes} onAssign={onAssign} readOnly={readOnly} />
    </div>
  );
}
