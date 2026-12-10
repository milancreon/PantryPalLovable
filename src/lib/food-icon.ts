// Picture shown beside a pantry item. Decoration only: it never affects matching.
const ICONS: Array<[RegExp, string]> = [
  [/egg/, "🥚"],
  [/milk|cream|yog/, "🥛"],
  [/cheese|parmesan|feta|mozzarella/, "🧀"],
  [/butter/, "🧈"],
  [/bread|toast|bun|bagel|tortilla|wrap|pita/, "🍞"],
  [/rice/, "🍚"],
  [/pasta|spaghetti|noodle|macaroni|penne/, "🍝"],
  [/chicken|turkey/, "🍗"],
  [/beef|steak|pork|lamb|mince|sausage/, "🥩"],
  [/bacon|ham/, "🥓"],
  [/fish|salmon|tuna|cod/, "🐟"],
  [/shrimp|prawn/, "🦐"],
  [/tomato/, "🍅"],
  [/potato/, "🥔"],
  [/carrot/, "🥕"],
  [/onion|shallot|leek/, "🧅"],
  [/garlic/, "🧄"],
  [/pepper|chil/, "🫑"],
  [/broccoli/, "🥦"],
  [/spinach|lettuce|kale|cabbage|salad|green/, "🥬"],
  [/cucumber|zucchini|courgette/, "🥒"],
  [/corn/, "🌽"],
  [/mushroom/, "🍄"],
  [/avocado/, "🥑"],
  [/bean|lentil|chickpea|pea/, "🫘"],
  [/banana/, "🍌"],
  [/apple/, "🍎"],
  [/lemon|lime/, "🍋"],
  [/orange/, "🍊"],
  [/berr|grape/, "🍓"],
  [/oil|vinegar|sauce|ketchup|mayo|mustard|stock|broth/, "🫙"],
  [/flour|sugar|oat|cereal/, "🌾"],
  [/honey|jam|syrup/, "🍯"],
  [/nut|almond|peanut|cashew/, "🥜"],
  [/herb|basil|parsley|cilantro|coriander|mint/, "🌿"],
  [/salt|spice|cumin|paprika|curry/, "🧂"],
  [/tofu/, "🧊"],
];

const BY_LOCATION: Record<string, string> = { fridge: "🥗", freezer: "❄️", pantry: "🥫" };

export function foodIcon(name: string, storageLocation: string): string {
  const lower = name.toLowerCase();
  for (const [pattern, icon] of ICONS) if (pattern.test(lower)) return icon;
  return BY_LOCATION[storageLocation] ?? "🧺";
}
