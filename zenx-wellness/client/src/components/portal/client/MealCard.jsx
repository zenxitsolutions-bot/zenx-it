import { useState } from 'react';
import { Check, Clock3, Repeat, Utensils, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { RecipeDetails } from './RecipeDetails';
import { RecipeMedia } from '@/components/portal/dietitian/RecipeMedia';
import { nutritionSummary } from '@/lib/recipeNutrition';

export function MealCard({ meal, onToggleEaten, onToggleSwap, isPending, canRequestSwap = true, swapUnavailableReason }) {
  const [open, setOpen] = useState(false);
  const recipe = meal.recipe;
  const title = recipe?.title ?? meal.customTitle ?? meal.mealType;
  const hasDetails = Boolean(recipe?.ingredients || recipe?.instructions || recipe?.kcal || recipe?.protein || recipe?.prepTime || recipe?.imageUrl || meal.notes);
  const macros = nutritionSummary(recipe, meal.servings);
  return <>
    <article className={`workspace-plan-card flex h-full min-w-0 flex-col overflow-hidden rounded-card border bg-card shadow-soft ${meal.completed ? 'border-brand/30' : 'border-line'}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 ${meal.completed ? 'bg-sage/60' : 'bg-mist'}`}>
        <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />{meal.time}</span>
        <div className="flex flex-wrap items-center gap-2"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${meal.completed ? 'bg-brand text-white' : 'border border-line bg-card text-forest'}`}>{meal.completed && <Check className="size-3" aria-hidden="true" />}{meal.completed ? 'Eaten' : 'Planned'}</span>
          {meal.swapRequested ? <span className="inline-flex items-center gap-1 rounded-full border border-line bg-calories-tint px-2.5 py-1 text-xs font-semibold text-forest"><Repeat className="size-3" aria-hidden="true" />Swap requested</span>
            : meal.swapResolvedAt && <span className="inline-flex items-center gap-1 rounded-full bg-sage px-2.5 py-1 text-xs font-semibold text-brand-strong"><Check className="size-3" aria-hidden="true" />Swap resolved</span>}</div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">{recipe ? <RecipeMedia recipe={recipe} className="size-16 shrink-0 rounded-2xl" /> : <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sage text-brand-strong"><Utensils className="size-5" aria-hidden="true" /></span>}<div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{meal.mealType}</p><h3 className="mt-1 text-lg font-semibold leading-snug text-forest">{title}</h3></div></div>
        {(macros.length > 0 || meal.servings) && <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl bg-mist px-4 py-3">{macros.slice(0,3).map((macro) => <span key={macro} className="text-sm font-semibold text-forest">{macro}</span>)}{meal.servings > 0 && <span className="text-xs text-muted-foreground">{meal.servings} serving{meal.servings === 1 ? '' : 's'}</span>}</div>}
        {recipe?.prepTime && <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />Preparation: {recipe.prepTime}</p>}
        {meal.notes && <p className="rounded-xl border-l-2 border-brand/40 bg-sage/20 px-3 py-2 text-sm text-forest">{meal.notes}</p>}
        {!!recipe?.tags?.length && <div className="flex flex-wrap gap-1.5">{recipe.tags.map((tag) => <span key={tag} className="rounded-full bg-sage/40 px-2 py-1 text-[11px] text-brand-strong">{tag}</span>)}</div>}
        {hasDetails && <Button className="w-fit" variant="outline" size="sm" onClick={() => setOpen(true)}><BookOpen className="size-3.5" aria-hidden="true" />View recipe</Button>}
        <div className="mt-auto space-y-2 border-t border-line pt-4"><Button className="w-full" onClick={onToggleEaten} disabled={isPending} aria-pressed={meal.completed}><Check className="size-4" aria-hidden="true" />{meal.completed ? 'Eaten - Undo' : 'Mark as eaten'}</Button><Button className="w-full" variant="outline" onClick={onToggleSwap} disabled={isPending || !canRequestSwap} aria-pressed={meal.swapRequested}><Repeat className="size-4" aria-hidden="true" />{meal.swapRequested ? 'Cancel swap request' : 'Request a swap'}</Button>{!canRequestSwap && <p className="text-xs text-muted-foreground">{swapUnavailableReason}{meal.swapRequested && ' Your existing request remains with your dietitian.'}</p>}</div>
      </div>
    </article>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{meal.mealType} - {meal.time}</DialogDescription></DialogHeader><RecipeDetails recipe={recipe} notes={meal.notes} servings={meal.servings} /></DialogContent></Dialog>
  </>;
}
