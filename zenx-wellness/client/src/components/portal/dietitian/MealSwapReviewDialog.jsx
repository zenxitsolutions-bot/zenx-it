import { Check, Repeat, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatCalendarDate } from '@/lib/calendarDate';
import { useMealSwapForm } from '@/hooks/useMealSwapForm';
import { RecipeMedia } from './RecipeMedia';

export function MealSwapReviewDialog({ review, recipes, canBrowseRecipes, loading, error, onRetry, busy, onClose, onSubmit }) {
  const editor = useMealSwapForm({ review, recipes, canBrowseRecipes, onSubmit });
  const { register, setValue, formState: { errors } } = editor.form;
  const currentTitle = review.meal.recipe?.title || review.meal.customTitle || review.meal.mealType;
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}><DialogContent className="sm:max-w-2xl">
    <DialogHeader><DialogTitle>Review meal swap</DialogTitle><DialogDescription>{review.clientName || 'Client'} · {formatCalendarDate(review.date, { weekday: 'short', month: 'short', day: 'numeric' })} · {review.meal.time} · {review.meal.mealType}</DialogDescription></DialogHeader>
    <div className="rounded-xl border border-line bg-calories-tint/50 p-4"><p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Repeat className="size-4" />Swap requested</p><p className="mt-2 font-semibold text-forest">{currentTitle}</p></div>
    <form className="space-y-4" onSubmit={editor.submit}>
      <div><h3 className="text-sm font-semibold text-forest">Choose a replacement</h3><div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Replacement food source">
        {canBrowseRecipes && <Button type="button" size="sm" variant={editor.values.foodSource === 'recipe' ? 'default' : 'outline'} disabled={busy} onClick={() => setValue('foodSource', 'recipe')}>Recipe library</Button>}
        <Button type="button" size="sm" variant={editor.values.foodSource === 'manual' ? 'default' : 'outline'} disabled={busy} onClick={() => setValue('foodSource', 'manual')}>Enter food manually</Button>
      </div></div>
      {editor.values.foodSource === 'recipe' ? <div className="space-y-2">
        <label className="flex items-center gap-2 rounded-xl border border-line px-3"><Search className="size-4 text-muted-foreground" /><span className="sr-only">Search replacement recipes</span><Input value={editor.search} onChange={(event) => editor.setSearch(event.target.value)} placeholder="Search replacement recipes…" className="border-0 bg-transparent shadow-none" disabled={busy} /></label>
        {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Loading recipes…</p> : error ? <p role="alert" className="p-3 text-sm">Recipes could not load. <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button></p>
          : <div className="grid max-h-52 gap-2 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2" role="group" aria-label="Replacement recipes">{editor.matching.slice(0, 30).map((recipe) => <button key={recipe._id} type="button" aria-pressed={editor.values.recipeId === recipe._id} disabled={busy} onClick={() => setValue('recipeId', recipe._id, { shouldValidate: true })} className={`flex min-w-0 items-center gap-3 rounded-lg border p-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand ${editor.values.recipeId === recipe._id ? 'border-brand bg-sage' : 'border-line bg-card hover:bg-mist'}`}>
            <RecipeMedia recipe={recipe} className="size-10 shrink-0 rounded-lg" /><span className="min-w-0 flex-1"><strong className="block break-words text-xs">{recipe.title}</strong><span className="text-xs text-muted-foreground">{recipe.mealType}</span></span>{editor.values.recipeId === recipe._id && <Check className="size-4 shrink-0 text-brand" />}
          </button>)}{!editor.matching.length && <p className="p-3 text-sm text-muted-foreground">No matching recipes. Try another search or enter the food manually.</p>}</div>}
        {editor.matching.length > 30 && <p className="text-xs text-muted-foreground">Search to narrow {editor.matching.length} recipes.</p>}
        {editor.selected && <p className="text-sm font-semibold text-brand-strong">Selected: {editor.selected.title}</p>}
        {errors.recipeId && <p role="alert" className="text-sm text-destructive">{errors.recipeId.message}</p>}
      </div> : <label className="grid gap-2 text-sm font-medium">Replacement food name<Input placeholder="e.g. Vegetable dal with rice" maxLength={255} disabled={busy} {...register('customTitle')} />{errors.customTitle && <span role="alert" className="text-sm text-destructive">{errors.customTitle.message}</span>}</label>}
      <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]"><label className="grid content-start gap-2 text-sm font-medium">Servings<Input type="number" min="0.5" max="50" step="0.5" disabled={busy} {...register('servings')} />{errors.servings && <span role="alert" className="text-xs text-destructive">{errors.servings.message}</span>}</label><label className="grid gap-2 text-sm font-medium">Note for the client<Textarea rows={2} maxLength={4000} disabled={busy} {...register('notes')} /></label></div>
      <p className="rounded-xl bg-mist p-3 text-xs leading-relaxed text-muted-foreground">This updates only {review.clientName || 'this client'}’s requested meal. Your saved plans and recipe library stay unchanged.</p>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy || !editor.ready}>{busy ? 'Replacing…' : 'Replace meal & notify client'}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
