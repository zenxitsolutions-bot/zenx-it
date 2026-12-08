export const MOTIVATIONS = [
  'Small steps today can become habits you feel good about tomorrow.',
  'Progress grows from patience, practice, and a little kindness to yourself.',
  'You do not need a perfect day to make a caring choice.',
  'Make room for meals you enjoy and habits that fit your life.',
  'Your next small step matters more than a perfect plan.',
  'A fresh start can begin with your very next choice.',
  'Give yourself the same care and encouragement you give to others.',
  'Build a routine that supports you, one manageable change at a time.',
  'Rest, nourishment, and movement all have a place in your day.',
  'Notice the little wins. They are part of your progress too.',
  'Choose consistency you can live with, at a pace that feels sustainable.',
  'Your wellbeing deserves attention, even on the busiest days.',
  'Keep learning what works for you. Your journey is your own.',
  'Celebrate showing up for yourself today.',
  'Let curiosity guide your next step, rather than criticism.',
  'A balanced routine leaves room for flexibility and enjoyment.',
  'Care for yourself today without waiting for a milestone.',
  'Some days call for a smaller step. It still counts.',
  'You can begin again without starting from zero.',
  'Nourish your day with food, connection, and time to recharge.',
  'Make your goals gentle enough to practise and meaningful enough to keep.',
  'Look for progress in how you feel, what you learn, and how you care for yourself.',
  'Take a breath. Choose one thing you can do for yourself today.',
  'Your wellbeing is a practice, not a finish line.',
];

export function chooseMotivation(previous, random = Math.random) {
  const choices = MOTIVATIONS.filter((message) => message !== previous);
  return choices[Math.floor(random() * choices.length)];
}
