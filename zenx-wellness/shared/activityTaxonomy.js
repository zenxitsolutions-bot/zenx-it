export const ACTIVITY_CATEGORIES = ['Exercise','Yoga','Stretching','Breathing','Weights','Gym Training','Stress Relief'];
export const ACTIVITY_FOCUS = ['Muscle building','Mobility','Stress relief','General fitness'];
export const ACTIVITY_MUSCLES = ['Full body','Upper body','Lower body','Chest','Back','Shoulders','Arms','Legs','Core'];
export const ACTIVITY_FILTERS = ['All','Muscle building','Stretches','Breathing','Weights','Gym training','Yoga','Stress relief','Basic movement'];
export const categoryLabel = (category) => ({Exercise:'Basic movement',Stretching:'Stretches','Gym Training':'Gym training','Stress Relief':'Stress relief'}[category] || category);
export function matchesActivityGroup(activity, group) {
  if(group==='All') return true;
  if(group==='Muscle building') return activity.focus?.includes('Muscle building') || ['Weights','Gym Training'].includes(activity.category);
  if(group==='Stress relief') return activity.focus?.includes('Stress relief') || activity.category==='Stress Relief';
  if(group==='Basic movement') return activity.category==='Exercise' && !activity.focus?.includes('Muscle building');
  return categoryLabel(activity.category)===group;
}
export function groupActivities(items) {
  const bodyweight=items.filter((item)=>item.category==='Exercise' && item.focus?.includes('Muscle building'));
  const other=items.filter((item)=>!bodyweight.includes(item));
  return [
    {category:'bodyweight-strength',label:'Muscle building · Bodyweight',items:bodyweight},
    ...ACTIVITY_CATEGORIES.map((category)=>({category,label:categoryLabel(category),items:other.filter((item)=>item.category===category)})),
  ].filter((group)=>group.items.length);
}
