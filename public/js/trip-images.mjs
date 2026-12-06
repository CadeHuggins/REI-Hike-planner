const images = {
  'day hike': '/images/mountain-trail.jpg',
  backpacking: '/images/alpine-valley.jpg',
  camping: '/images/forest-camp.jpg',
  mountaineering: '/images/alpine-summits.jpg',
  other: '/images/forest-trail.jpg'
};

const aliases = {
  hiking: 'day hike',
  'day hiking': 'day hike',
  'hiking and camping': 'camping'
};

export function tripImage(tripType) {
  const type = tripType.trim().toLowerCase();
  const key = Object.hasOwn(aliases, type) ? aliases[type] : type;
  return Object.hasOwn(images, key) ? images[key] : images.other;
}
