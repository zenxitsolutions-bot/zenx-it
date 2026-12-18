import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedDietEditorSchema, validateSavedDietMeals } from './savedDietValidation.js';

const meal = { day:'Monday',time:'8:00 AM',mealType:'Breakfast',foodSource:'recipe',recipeId:'recipe-1' };
test('saved-diet form rejects nonexistent dates and durations outside one to ninety days', () => {
  const base = {title:'Saved week',start:'2026-12-18',days:'7',dietitian:''};
  assert.equal(savedDietEditorSchema.parse(base).days,7);
  for (const patch of [{start:'2026-02-30'},{start:'12/18/2026'},{days:''},{days:0},{days:91},{days:1.5},{title:' '}]) {
    assert.equal(savedDietEditorSchema.safeParse({...base,...patch}).success,false);
  }
});
test('chart validation uses only the active food source and rejects empty or invalid meals', () => {
  assert.equal(validateSavedDietMeals([meal],'2026-12-14'),null);
  assert.match(validateSavedDietMeals([{...meal,foodSource:'manual',customTitle:''}],'2026-12-14'),/every meal/);
  assert.match(validateSavedDietMeals([{...meal,time:'25:00'}],'2026-12-14'),/valid time/);
  assert.match(validateSavedDietMeals([{...meal,mealType:'Custom',customMealType:' '}],'2026-12-14'),/category/);
  assert.match(validateSavedDietMeals([],'2026-12-14'),/at least one/);
});
test('chart validation catches identical clock times expressed in 12-hour and 24-hour formats', () => {
  assert.match(validateSavedDietMeals([meal,{...meal,time:'08:00',recipeId:'recipe-2'}],'2026-12-14'),/same date and time/);
  assert.equal(validateSavedDietMeals([meal,{...meal,time:'08:15',recipeId:'recipe-2'}],'2026-12-14'),null);
});
