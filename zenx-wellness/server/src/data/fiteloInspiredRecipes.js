import { catalogImageFor } from './healthyIndianRecipeContent.js';

// Original single-serving adaptations of the linked recipe ideas, not verbatim copies.
// Nutrition is estimated for these quantities, not claimed as Fitelo's published analysis.
const entries = [
  ['Sprout Dosa', 'sprout-dosa', 'Breakfast', 15, 15, '2 small dosas', [240, 12, 32, 7, 7, 5], 'Dairy',
    '100 g sprouted moong\n60 g plain yogurt\n15 g rice flour\n5 g ginger\n1/4 tsp cumin\n1 tsp oil\nWater and salt to taste',
    'Blend rinsed sprouts, yogurt, ginger and cumin with a little water.\nMix in rice flour and salt to make a pourable batter.\nSpread two thin dosas on a hot pan using measured oil.\nCook thoroughly on both sides until the centres are set.'],
  ['Paruppu Usili', 'paruppu-usili', 'Lunch', 15, 25, '1 bowl', [260, 12, 35, 8, 10, 4], 'None',
    '40 g dry toor dal, soaked 2 hours\n150 g green beans\n1 tsp oil\n1 dried red chilli\n1/4 tsp each mustard and cumin\n1 pinch gluten-free asafoetida\nSalt to taste',
    'Drain dal and pulse coarsely with chilli and a little water.\nSteam the mixture for 12–15 minutes until cooked, then crumble.\nSteam chopped beans until tender.\nHeat oil with mustard, cumin and asafoetida; toss with beans and lentil crumbs.'],
  ['Jowar Upma', 'jowar-upma-recipe', 'Breakfast', 10, 25, '1 bowl', [290, 8, 49, 7, 7, 5], 'None',
    '50 g cracked jowar\n100 g chopped carrot, beans and peas\n25 g onion\n1 tsp oil\n1/4 tsp each mustard and cumin\n1 pinch turmeric\nWater and salt to taste',
    'Rinse cracked jowar and cook in water until tender, following packet timings.\nHeat oil and crackle mustard and cumin.\nAdd onion, vegetables and turmeric and cook until tender.\nFold in cooked jowar, season and warm through.'],
  ['Beetroot Oats Chilla', 'beetroot-oats-chilla', 'Breakfast', 15, 15, '2 small chillas', [305, 10, 49, 8, 7, 8], 'Gluten, Dairy',
    '30 g ground oats\n15 g semolina\n10 g besan\n60 g cooked beetroot\n30 g plain yogurt\n40 g chopped onion and capsicum\n1 tsp oil\n1 pinch ajwain\nWater and salt to taste',
    'Puree beetroot with yogurt and a little water.\nCombine oats, semolina and besan with the puree; rest for 10 minutes.\nFold in vegetables, ajwain and salt.\nCook two chillas on a pan with measured oil, turning until both sides and centres are cooked.'],
  ['Chole Poha', 'chole-poha', 'Breakfast', 10, 10, '1 bowl', [335, 11, 57, 7, 8, 5], 'None',
    '40 g dry poha\n80 g fully cooked chickpeas\n40 g onion\n30 g carrot\n1 tsp oil\n1/4 tsp mustard\n4 curry leaves\n1 pinch turmeric\nLemon and salt to taste',
    'Briefly rinse poha and drain until softened.\nHeat oil with mustard and curry leaves, then soften onion and carrot.\nAdd chickpeas and turmeric and heat thoroughly.\nFold in poha, cover on low heat for 3 minutes and finish with lemon.'],
  ['Sattu Paratha', 'sattu-paratha-recipe', 'Breakfast', 15, 15, '2 small parathas', [355, 14, 56, 9, 10, 4], 'Gluten',
    '55 g whole-wheat flour\n30 g sattu\n25 g onion\n5 g coriander\n1 tsp oil\n2 tsp lemon juice\n1/4 tsp ajwain\nWater and salt to taste',
    'Knead wheat flour with water and let the dough rest.\nMoisten sattu with onion, coriander, lemon, ajwain and a little water.\nFill two dough portions, seal and roll gently.\nCook both sides with measured oil until the dough is fully cooked.'],
  ['Ragi Roti', 'ragi-roti-recipe', 'Breakfast', 10, 15, '2 small rotis', [245, 6, 45, 6, 7, 2], 'None',
    '60 g ragi flour\n1 tsp oil\n1/4 tsp cumin\nWarm water and salt to taste',
    'Mix ragi flour with cumin and salt.\nAdd warm water gradually and knead into a soft dough.\nPat two thin rotis on baking paper and transfer to a warm pan.\nRemove paper and cook both sides with measured oil until firm and fully cooked.'],
  ['Whole-Wheat Focaccia', '../diet/focaccia-bread', 'Snacks', 20, 25, '1 piece (one eighth of loaf)', [195, 5, 31, 6, 4, 1], 'Gluten',
    'For 8 servings:\n240 g whole-wheat flour\n120 g all-purpose flour\n7 g instant yeast\n30 ml olive oil\n280 ml lukewarm water\n1 tsp rosemary\n1/2 tsp salt',
    'Mix flours, yeast, salt and water into a sticky dough; incorporate half the oil.\nCover and allow to rise until doubled, about 60–90 minutes.\nSpread in a lined baking tin, rest 30 minutes and dimple with fingertips.\nBrush with remaining oil, sprinkle rosemary and bake at 220°C for 20–25 minutes until cooked; cool and cut into 8.'],
  ['Banana Raisin Oats Biscuits', 'healthy-guilt-free-oats-cookies-recipe', 'Snacks', 10, 20, '2 small biscuits (of 12)', [130, 3, 28, 1, 3, 11], 'None',
    'For 12 small biscuits:\n100 g rolled oats\n2 medium ripe bananas (240 g peeled)\n40 g raisins\n1/4 tsp cinnamon',
    'Heat oven to 180°C and line a baking tray.\nMash bananas and mix with oats, raisins and cinnamon.\nRest for 5 minutes, then shape 12 small biscuits.\nBake for 15–20 minutes until set and lightly browned; cool before serving.'],
  ['Ragi Date Biscuits', 'ragi-biscuits', 'Snacks', 20, 20, '2 biscuits (of 16)', [150, 3, 24, 5, 3, 8], 'Gluten, Dairy',
    'For 16 biscuits:\n60 g ragi flour\n60 g whole-wheat flour\n60 g date syrup\n25 g ghee\n30–50 ml milk\n1/4 tsp baking powder\n1/4 tsp vanilla',
    'Toast ragi flour lightly and let it cool.\nMix flours and baking powder, then rub in ghee.\nAdd date syrup, vanilla and just enough milk for a firm dough; chill 20 minutes.\nShape 16 biscuits and bake at 180°C for 15–20 minutes until set; cool on a rack.'],
  ['Baked Atta Cookies', 'baked-atta-cookies-recipe', 'Snacks', 10, 20, '2 cookies (of 16)', [140, 3, 19, 6, 2, 7], 'Gluten, Eggs',
    'For 16 cookies:\n100 g whole-wheat flour\n60 g date syrup\n25 g coconut oil\n1 egg\n1/2 tsp baking powder\n1/2 tsp vanilla',
    'Heat oven to 180°C and line a tray.\nMix flour and baking powder in one bowl; whisk egg, oil, date syrup and vanilla in another.\nCombine into a soft dough and portion into 16 cookies.\nBake for 15–20 minutes until set and golden, then cool completely.'],
  ['Yogurt Chicken Tikka Bites', 'chicken-tikka', 'Snacks', 15, 20, '1 small starter plate', [230, 36, 6, 7, 1, 3], 'Dairy',
    '150 g raw skinless chicken breast\n40 g plain yogurt\n50 g capsicum\n1 tsp oil\n1 tsp ginger-garlic paste\n2 tsp lemon juice\n1/4 tsp each paprika and garam masala\nSalt to taste',
    'Dice chicken without rinsing it and mix with yogurt, lemon, ginger-garlic and spices.\nCover and refrigerate for at least 30 minutes.\nThread chicken and capsicum onto skewers and brush with measured oil.\nBake at 220°C for about 15–20 minutes, turning once, until chicken reaches 74°C internally.'],
  ['Grilled Chicken Breast Bites', 'grilled-chicken-breast', 'Snacks', 10, 15, '1 small starter plate', [220, 35, 3, 8, 0, 1], 'None',
    '150 g raw skinless chicken breast\n1 tsp olive oil\n2 tsp lemon juice\n1 small garlic clove\n1/4 tsp each black pepper and dried oregano\nSalt to taste',
    'Coat chicken with oil, lemon, crushed garlic, pepper and oregano.\nCover and refrigerate for 20 minutes.\nGrill on medium heat, turning as needed, until the thickest part reaches 74°C.\nRest for 5 minutes and cut into appetizer-size pieces.'],
  ['Baked Chicken Nuggets', 'chicken-nuggets-recipe', 'Snacks', 15, 20, '1 starter portion', [295, 36, 19, 9, 2, 3], 'Gluten, Eggs, Dairy',
    '140 g raw skinless chicken breast\n25 g whole-wheat breadcrumbs\n25 g plain yogurt\n1/2 beaten egg\n1/2 tsp oil\n1/4 tsp each paprika, garlic powder and pepper\nSalt to taste',
    'Cut chicken into even bite-size pieces and coat with yogurt and spices.\nCover and refrigerate for 30 minutes.\nDip in beaten egg, coat lightly with breadcrumbs and place on a lined tray; brush with oil.\nBake at 210°C for about 18–22 minutes, turning halfway, until each piece reaches 74°C internally.'],
];

export const FITELO_INSPIRED_RECIPES = entries.map(([title, slug, mealType, prep, cook, portionSize, macros, allergens, ingredients, steps]) => {
  const chicken = title.includes('Chicken');
  const egg = allergens.includes('Eggs');
  const dietType = chicken || egg ? 'Non-Vegetarian' : allergens.includes('Dairy') ? 'Vegetarian' : 'Vegan';
  const [kcal, protein, carbs, fat, fiber, sugar] = macros;
  const source = slug.startsWith('../') ? `https://fitelo.co/${slug.slice(3)}/` : `https://fitelo.co/recipes/${slug}/`;
  return {
    title, emoji: chicken ? '🍗' : /Biscuits|Cookies/.test(title) ? '🍪' : title.includes('Focaccia') ? '🍞' : '🍲',
    mealType, suitableMealType: mealType, cuisine: title.includes('Focaccia') ? 'Italian' : 'Indian', dietType,
    prepTime: `${prep} min`, cookTime: `${cook} min`, totalTime: `${prep + cook} min active time; additional resting where specified`,
    servings: 1, portionSize, kcal, protein, carbs, fat, fiber, sugar, allergens,
    tags: [dietType, ...(protein >= 15 ? ['High Protein'] : []), ...(fiber >= 5 ? ['High Fiber'] : [])],
    ingredients, instructions: steps.split('\n').map((line, i) => `${i + 1}. ${line}`).join('\n'),
    healthNotes: `Adapted recipe idea from Fitelo: ${source} Quantities and method adapted for this catalog. Estimated nutrition per listed portion, not Fitelo-verified. ${/Date|Atta Cookies/.test(title) ? 'Contains date syrup; not sugar-free. ' : ''}${title.includes('Banana Raisin') ? 'Contains naturally occurring sugars from fruit. ' : ''}${/For \d+/.test(ingredients) ? 'Ingredients make a batch; portion and nutrition describe one serving.' : ''}`,
    imageUrl: catalogImageFor(title),
  };
});
