const catalog = {
  water: ['Water bottle', 'Carry drinking water in a reusable bottle or reservoir.', 'water'],
  treatment: ['Water treatment', 'Plan a suitable filter or treatment method if you expect to refill outdoors.', 'water'],
  jug: ['Water storage container', 'Keep extra drinking and cooking water at camp.', 'water'],
  map: ['Map and compass', 'Bring a route map and a backup to electronic navigation.', 'navigation'],
  layers: ['Warm layer', 'Pack an extra insulating layer for stops or changing temperatures.', 'clothing'],
  shell: ['Rain shell', 'Bring a windproof, waterproof layer for wet or exposed conditions.', 'clothing'],
  sun: ['Sun protection', 'Pack sunglasses, sunscreen, and a hat for exposed stretches.', 'clothing'],
  headlamp: ['Headlamp', 'Carry hands-free lighting with a charged battery or spare batteries.', 'emergency'],
  firstAid: ['First-aid kit', 'Choose supplies appropriate for your group and trip length.', 'emergency'],
  bivy: ['Emergency bivy', 'Pack a compact backup shelter for an unexpected stop.', 'shelter'],
  tarp: ['Tarp', 'Bring a cover sized for your camp or emergency shelter needs.', 'shelter'],
  snacks: ['Trail snacks', 'Carry food you can eat on the move and extra for delays.', 'food'],
  meals: ['Trip meals', 'Plan meals and extra food for the length of the outing.', 'food'],
  stove: ['Camp stove and fuel', 'Check local stove and fire restrictions before packing fuel.', 'food'],
  daypack: ['Daypack', 'Choose a pack that comfortably holds water, layers, and supplies.', 'clothing'],
  backpack: ['Overnight backpack', 'Choose a pack that fits your overnight equipment and water.', 'clothing'],
  tent: ['Tent', 'Choose a shelter appropriate for the expected conditions and group size.', 'shelter'],
  sleep: ['Sleeping bag and pad', 'Choose a sleep system suited to expected overnight temperatures.', 'shelter'],
  lantern: ['Camp lantern', 'Bring area lighting for camp chores after dark.', 'emergency'],
  whistle: ['Emergency whistle', 'Keep an audible signaling device within reach.', 'emergency'],
  helmet: ['Climbing helmet', 'Consider a climbing-rated helmet suitable for the objective.', 'clothing'],
  boots: ['Mountaineering boots', 'Use boots appropriate to the route and compatible with your traction equipment.', 'clothing'],
  crampons: ['Crampons', 'For routes where traction is needed, confirm boot compatibility and get appropriate training.', 'clothing']
};

const profiles = {
  'Day hike': ['water', 'map', 'layers', 'shell', 'sun', 'headlamp', 'firstAid', 'bivy', 'snacks', 'daypack'],
  Backpacking: ['backpack', 'water', 'treatment', 'map', 'shell', 'tent', 'sleep', 'stove', 'meals', 'headlamp', 'firstAid'],
  Camping: ['tent', 'sleep', 'jug', 'map', 'layers', 'stove', 'meals', 'firstAid', 'lantern', 'tarp'],
  Mountaineering: ['helmet', 'boots', 'crampons', 'water', 'map', 'layers', 'shell', 'bivy', 'snacks', 'headlamp', 'firstAid'],
  Other: ['water', 'map', 'layers', 'shell', 'sun', 'snacks', 'firstAid', 'tarp', 'headlamp', 'whistle']
};

function recommendationsFor(tripType) {
  const normalized = tripType.trim().toLowerCase();
  const aliases = { hiking: 'Day hike', 'day hiking': 'Day hike', 'hiking and camping': 'Camping' };
  const profile = Object.keys(profiles).find((type) => type.toLowerCase() === normalized)
    ?? (Object.hasOwn(aliases, normalized) ? aliases[normalized] : 'Other');
  const recommendations = profiles[profile].map((id) => {
    const [name, description, icon] = catalog[id];
    return { id, name, description, icon };
  });
  return { profile, recommendations };
}

function equipmentKey(name) {
  return name.trim().toLowerCase();
}

module.exports = { recommendationsFor, equipmentKey };
