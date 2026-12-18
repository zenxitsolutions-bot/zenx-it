import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mealSwapReviewSchema, hasReviewedSwapReplacement } from '@/lib/mealSwapReview';

export function useMealSwapForm({ review, recipes, canBrowseRecipes, onSubmit }) {
  const [search, setSearch] = useState('');
  const form = useForm({ resolver: zodResolver(mealSwapReviewSchema), defaultValues: {
    foodSource: canBrowseRecipes ? 'recipe' : 'manual', recipeId: review.initialRecipeId || '',
    customTitle: '', servings: review.meal.servings || 1, notes: review.meal.notes || '',
  } });
  const values = useWatch({ control: form.control });
  const selected = recipes.find((recipe) => recipe._id === values.recipeId);
  const matching = recipes.filter((recipe) => `${recipe.title} ${recipe.mealType}`.toLowerCase().includes(search.trim().toLowerCase()));
  return { form, values, selected, search, setSearch, matching,
    ready: hasReviewedSwapReplacement(review.meal, values), submit: form.handleSubmit(onSubmit) };
}
