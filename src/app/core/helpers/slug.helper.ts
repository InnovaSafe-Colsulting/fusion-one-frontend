const ES_TO_EN: Record<string, string> = {
  // Vocales con tilde
  'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u',
  'à': 'a', 'è': 'e', 'ì': 'i', 'ò': 'o', 'ù': 'u',
  'ä': 'a', 'ë': 'e', 'ï': 'i', 'ö': 'o', 'ü': 'u',
  'â': 'a', 'ê': 'e', 'î': 'i', 'ô': 'o', 'û': 'u',
  // Consonantes especiales
  'ñ': 'n', 'ç': 'c',
  // Palabras comunes español → inglés
  'bebidas': 'drinks',
  'bebida':  'drink',
  'comidas': 'foods',
  'comida':  'food',
  'postres': 'desserts',
  'postre':  'dessert',
  'entradas': 'starters',
  'entrada':  'starter',
  'platos':   'dishes',
  'plato':    'dish',
  'carnes':   'meats',
  'carne':    'meat',
  'pescados': 'fish',
  'pescado':  'fish',
  'mariscos': 'seafood',
  'marisco':  'seafood',
  'sopas':    'soups',
  'sopa':     'soup',
  'ensaladas':'salads',
  'ensalada': 'salad',
  'pizzas':   'pizzas',
  'pizza':    'pizza',
  'pastas':   'pastas',
  'pasta':    'pasta',
  'snacks':   'snacks',
  'snack':    'snack',
  'jugos':    'juices',
  'jugo':     'juice',
  'cocteles': 'cocktails',
  'coctel':   'cocktail',
  'cócteles': 'cocktails',
  'cóctel':   'cocktail',
  'vinos':    'wines',
  'vino':     'wine',
  'cervezas': 'beers',
  'cerveza':  'beer',
  'cafes':    'coffees',
  'cafe':     'coffee',
  'café':     'coffee',
  'cafés':    'coffees',
  'tés':      'teas',
  'te':       'tea',
  'té':       'tea',
  'licores':  'liquors',
  'licor':    'liquor',
  'gaseosas': 'sodas',
  'gaseosa':  'soda',
  'aguas':    'waters',
  'agua':     'water',
  'helados':  'ice-creams',
  'helado':   'ice-cream',
  'tortas':   'cakes',
  'torta':    'cake',
  'pasteles': 'pastries',
  'pastel':   'pastry',
  'panes':    'breads',
  'pan':      'bread',
  'carnes frias': 'cold-cuts',
  'carne fria':   'cold-cut',
  'vegetariano':  'vegetarian',
  'vegano':       'vegan',
  'sin gluten':   'gluten-free',
  'principal':    'main',
  'especial':     'special',
  'especiales':   'specials',
  'promocion':    'promotion',
  'promociones':  'promotions',
  'promoción':    'promotion',
  'nuevo':        'new',
  'nuevos':       'new',
  'popular':      'popular',
  'populares':    'popular',
};

export function toSlug(name: string): string {
  let result = name.toLowerCase().trim();

  // Reemplazar palabras completas primero (más largas primero para evitar conflictos)
  const wordKeys = Object.keys(ES_TO_EN)
    .filter(k => k.includes(' '))
    .sort((a, b) => b.length - a.length);

  for (const key of wordKeys) {
    result = result.replace(new RegExp(key, 'g'), ES_TO_EN[key]);
  }

  // Reemplazar caracteres individuales
  result = result.split('').map(c => ES_TO_EN[c] ?? c).join('');

  // Limpiar y formatear
  return result
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
