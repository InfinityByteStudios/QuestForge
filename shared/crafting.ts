// Crafting recipes. Ingredients and results are item ids from the server's item list.
export interface Recipe {
  id: string;
  name: string;
  icon: string;
  description: string;
  ingredients: Array<{ id: string; quantity: number }>;
  result: { id: string; quantity: number };
}

export const RECIPES: Recipe[] = [
  {
    id: 'brew_potion', name: 'Brew Health Potion', icon: '💊',
    description: 'Boil three healing herbs into a potion.',
    ingredients: [{ id: 'herb', quantity: 3 }],
    result: { id: 'health_potion', quantity: 1 },
  },
  {
    id: 'brew_elixir', name: 'Brew Elixir', icon: '🧪',
    description: 'Blend potions with a magic scroll into a powerful elixir.',
    ingredients: [{ id: 'health_potion', quantity: 3 }, { id: 'magic_scroll', quantity: 1 }],
    result: { id: 'elixir', quantity: 1 },
  },
];

export const recipeById = (id: string): Recipe | undefined => RECIPES.find(r => r.id === id);
