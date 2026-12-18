import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLocalMeal, toApiMeal, hasSwapReplacement } from './planBuilder.js';
import { capturePlanSave, hasNewPlanEdits, acknowledgeMealStates } from './planSaveState.js';
import { mealSwapResolutions } from './mealFood.js';

test('a recipe assigned to a named custom slot survives save and reload', () => {
  const local = { day:'Monday',time:'10:30 AM',mealType:'Custom',customMealType:'Before training',recipeId:'banana',foodSource:'recipe',customTitle:'',servings:1 };
  const api = toApiMeal(local);
  assert.equal(api.recipe,'banana'); assert.equal(api.customTitle,null);
  assert.equal(api.mealType,'Before training');
  const restored=toLocalMeal({...api,recipe:{_id:'banana',title:'Banana'}});
  assert.equal(restored.recipeId,'banana');assert.equal(restored.customMealType,'Before training');
  assert.equal(restored.foodSource,'recipe');assert.equal(toApiMeal(restored).recipe,'banana');
});

test('manual food survives in a standard meal slot without sending both food sources', () => {
  const api=toApiMeal({day:'Monday',time:'1:00 PM',mealType:'Lunch',recipeId:'previous-recipe',customTitle:'  Rice and dal  ',foodSource:'manual',recipeOverride:{title:'Old food'}});
  assert.equal(api.recipe,null);assert.equal(api.customTitle,'Rice and dal');assert.equal(api.recipeOverride,null);
  const local=toLocalMeal(api);assert.equal(local.foodSource,'manual');assert.equal(toApiMeal(local).customTitle,'Rice and dal');
});

test('custom meal swap can switch from manual food to a recipe without clearing its category', () => {
  const meal=toLocalMeal({day:'Monday',time:'10:30 AM',mealType:'After training',customTitle:'Milk',swapRequested:true});
  assert.equal(hasSwapReplacement(meal),false);
  const replacement={...meal,foodSource:'recipe',recipeId:'curd'};
  assert.equal(hasSwapReplacement(replacement),true);
  assert.equal(toApiMeal(replacement).recipe,'curd');assert.equal(toApiMeal(replacement).customTitle,null);
  assert.equal(toApiMeal(replacement).mealType,'After training');
});

test('unused food buffers do not produce false swap replacements', () => {
  const meal=toLocalMeal({day:'Monday',time:'8:00 AM',mealType:'Breakfast',recipe:{_id:'idli'},swapRequested:true});
  assert.equal(hasSwapReplacement({...meal,customTitle:'Unused draft'}),false);
  assert.equal(hasSwapReplacement({...meal,foodSource:'manual',customTitle:'Dosa'}),true);
  assert.equal(hasSwapReplacement({...meal,foodSource:'manual',customTitle:''}),false);
});

test('a save acknowledges only its snapshot and detects edits made before the next debounce', () => {
  const first=[{recipeId:'idli'}];
  const snapshot=capturePlanSave('Week',first,'2026-12-24');
  assert.equal(hasNewPlanEdits(snapshot,'Week',first,'2026-12-24'),false);
  assert.equal(hasNewPlanEdits(snapshot,'Week',[...first,{customTitle:'Milk'}],'2026-12-24'),true);
  assert.equal(hasNewPlanEdits(snapshot,'New title',first,'2026-12-24'),true);
  assert.equal(hasNewPlanEdits(snapshot,'Week',first,'2026-12-25'),true);
  assert.equal(snapshot.meals.length,1);
});

test('published plan save resolves only requested meals with an actual replacement', () => {
  const requested=toLocalMeal({day:'Monday',time:'8:00 AM',mealType:'Breakfast',recipe:{_id:'idli',title:'Idli'},swapRequested:true});
  const ordinary={...requested,day:'Tuesday',swapRequested:false,recipeId:'dosa'};
  const replacement={...requested,recipeId:'dosa'};
  assert.deepEqual(mealSwapResolutions([requested,ordinary,replacement],[]),[{day:'Monday',time:'8:00 AM',previousMeal:'Idli'}]);
});

test('server acknowledgment clears the resolved swap badge without losing editor identity', () => {
  const submitted=[{localId:'stable',recipeId:'dosa',swapRequested:true,pendingNotify:true,swapOriginalTitle:'Idli'}];
  const resolvedAt='2026-12-18T16:00:00.000Z';
  const acknowledged=acknowledgeMealStates(submitted,[{completed:false,swapRequested:false,swapResolvedAt:resolvedAt}]);
  assert.equal(acknowledged[0].swapRequested,false);assert.equal(acknowledged[0].pendingNotify,false);
  assert.equal(acknowledged[0].swapOriginalTitle,undefined);assert.equal(acknowledged[0].localId,'stable');
  assert.equal(acknowledged[0].recipeId,'dosa');assert.equal(submitted[0].swapRequested,true);
  assert.equal(acknowledged[0].swapResolvedAt,resolvedAt);
});

test('swap resolution history survives reload but is never submitted by a staff editor', () => {
  const resolvedAt='2026-12-18T16:00:00.000Z';
  const meal=toLocalMeal({day:'Monday',time:'1:00 PM',mealType:'Lunch',customTitle:'Dal',swapResolvedAt:resolvedAt});
  assert.equal(meal.swapResolvedAt,resolvedAt);
  assert.equal(Object.hasOwn(toApiMeal(meal),'swapResolvedAt'),false);
  const next=acknowledgeMealStates([meal],[{completed:true,swapRequested:true,swapResolvedAt:null}])[0];
  assert.equal(next.completed,true);assert.equal(next.swapRequested,true);assert.equal(next.swapResolvedAt,null);
});
