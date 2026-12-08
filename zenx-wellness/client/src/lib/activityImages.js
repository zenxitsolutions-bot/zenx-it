import { categoryLabel } from './activityTaxonomy';
const ROOT = '/images/activities/';
const CATEGORY_IMAGES = { Exercise: 'movement', Yoga: 'yoga', Stretching: 'stretching', Breathing: 'breathing', 'Stress Relief': 'breathing', Weights: 'weights', 'Gym Training': 'weights' };
export function activityImage(activity) {
  const backLeg = activity?._id === 'starter-activity-back-leg' || activity?.id === 'starter-activity-back-leg' || activity?.name?.toLowerCase() === 'supported back leg lift';
  const preset = ROOT + (backLeg ? 'back-leg' : CATEGORY_IMAGES[activity?.category] ?? 'movement') + '.webp';
  return {
    src: activity?.imageUrl || preset, fallback: preset,
    alt: activity?.imageUrl || backLeg ? activity?.name || 'Activity' : `${categoryLabel(activity?.category) || 'Movement'} category photo`,
    caption: activity?.imageUrl || backLeg ? '' : `${categoryLabel(activity?.category) || 'Movement'} photo`,
  };
}
