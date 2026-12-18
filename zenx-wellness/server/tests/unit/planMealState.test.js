import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcilePlanMealState, storedPlanMeal } from '../../src/lib/planMealState.js';
const week='2028-01-03',now=new Date('2026-12-18T12:00:00.000Z');
const lunch=(customTitle='Rice and dal',extra={})=>({day:'Monday',time:'1:00 PM',mealType:'Lunch',customTitle,servings:1,...extra});
const reconcile=(previous,meals,extra={})=>reconcilePlanMealState({previous,previousWeek:week,meals,week,now,...extra});

test('unchanged food follows its actual calendar day across reordered, aliased and retimed slots',()=>{
  const previous=[lunch('Rice and dal',{completed:true,swapRequested:true}),lunch('Curd',{time:'2:00 PM',completed:true})];
  const original=structuredClone(previous);
  const result=reconcile(previous,[lunch('Curd',{day:week,time:'14:00',completed:false}),lunch(' rice   and DAL ',{day:week,time:'3:00 PM',notes:'New note'})]);
  assert.equal(result.meals[0].completed,true);assert.equal(result.meals[1].completed,true);assert.equal(result.meals[1].swapRequested,true);assert.equal(result.meals[1].swapResolvedAt,null);
  assert.deepEqual(result.resolutions,[]);assert.deepEqual(previous,original);
});

test('only a changed requested food gains a resolved timestamp and resets that meals completion',()=>{
  const previous=[lunch('Rice and dal',{completed:true,swapRequested:true}),lunch('Curd',{time:'2:00 PM',completed:true})];
  const result=reconcile(previous,[lunch('Vegetable khichdi',{time:'13:00',completed:true,swapRequested:true}),lunch('Curd',{time:'2:00 PM'})]);
  assert.equal(result.meals[0].completed,false);assert.equal(result.meals[0].swapRequested,false);assert.equal(result.meals[0].swapResolvedAt,now);
  assert.equal(result.meals[1].completed,true);assert.equal(result.resolutions.length,1);assert.equal(result.resolutions[0].previous.customTitle,'Rice and dal');assert.equal(result.resolutions[0].nextIndex,0);
});

test('existing resolved history is retained and client-provided flags cannot create history for new foods',()=>{
  const resolvedAt='2026-12-17T12:00:00.000Z';
  const result=reconcile([lunch('Rice and dal',{swapResolvedAt:resolvedAt})],[lunch('Rice and dal',{swapRequested:true}),lunch('Curd',{time:'2:00 PM',completed:true,swapRequested:true,swapResolvedAt:resolvedAt})]);
  assert.equal(result.meals[0].swapResolvedAt,resolvedAt);assert.equal(result.meals[0].swapRequested,false);
  assert.equal(result.meals[1].swapResolvedAt,null);assert.equal(result.meals[1].swapRequested,false);assert.equal(result.meals[1].completed,false);
});

test('decorative override changes preserve pending swaps but portions or recipe instructions resolve them',()=>{
  const original=lunch(undefined,{customTitle:null,recipe:{_id:'dal',title:'Dal'},recipeOverride:{ingredients:'Dal',instructions:'Steam',emoji:'A'},swapRequested:true});
  const same=lunch(undefined,{customTitle:null,recipe:'dal',recipeOverride:{emoji:'B',instructions:'Steam',ingredients:'Dal'}});
  assert.equal(reconcile([original],[same]).meals[0].swapRequested,true);
  for(const change of [{servings:2},{recipeOverride:{ingredients:'Dal',instructions:'Bake'}}]) {
    const result=reconcile([original],[{...same,...change}]);assert.equal(result.meals[0].swapRequested,false);assert.equal(result.meals[0].swapResolvedAt,now);assert.equal(result.resolutions.length,1);
  }
});

test('saving full default recipe customization does not falsely fulfill a pending swap',()=>{
  const catalog={_id:'dal',title:'Dal',ingredients:'Dal and rice',instructions:'Steam',servings:1,prepTime:'5 minutes',kcal:null};
  const previous=lunch(undefined,{customTitle:null,recipe:'dal',swapRequested:true});
  const same={...previous,recipeOverride:{title:'Dal',instructions:'Steam',ingredients:'Dal and rice',servings:1,prepTime:'5 minutes',kcal:null,emoji:'New icon'}};
  const result=reconcile([previous],[same],{recipes:new Map([['dal',catalog]])});
  assert.equal(result.meals[0].swapRequested,true);assert.equal(result.meals[0].swapResolvedAt,null);assert.deepEqual(result.resolutions,[]);
});

test('missing, cross-date and ambiguous requested replacements are rejected instead of silently losing requests',()=>{
  const requested=lunch('Rice and dal',{swapRequested:true});
  for(const meals of [[],[lunch('New lunch',{day:'Tuesday'})],[lunch('New lunch',{mealType:'Dinner'})],[lunch('A',{time:'2:00 PM'}),lunch('B',{time:'3:00 PM'})]]) {
    assert.throws(()=>reconcile([requested],meals),error=>error.status===409&&/pending meal swap/i.test(error.message));
  }
  assert.throws(()=>reconcile([requested],[lunch('Rice and dal')],{week:'2028-01-04'}),error=>error.status===409);
  assert.throws(()=>reconcile([requested],[lunch('Khichdi')],{resolveSwaps:false}),error=>error.status===409&&/publish/i.test(error.message));
});

test('stored meal mapping includes trusted state and uses customized titles for resolution messages',()=>{
  const meal=storedPlanMeal({day:'Monday',time:'1:00 PM',meal_type:'Lunch',recipe_id:'dal',recipe_title:'Dal',recipe_override:JSON.stringify({title:'Soft dal'}),servings:'2',completed:1,swap_requested:0,swap_resolved_at:now});
  assert.equal(meal.recipe._id,'dal');assert.equal(meal.recipe.title,'Soft dal');assert.equal(meal.servings,2);assert.equal(meal.completed,true);assert.equal(meal.swapResolvedAt,now);
});
