import { authRequest } from './api.js';

authRequest('me').then(() => {
  document.querySelectorAll('[data-guest]').forEach((item) => { item.hidden = true; });
  document.querySelector('[data-member]').hidden = false;
  const heroAction = document.querySelector('[data-hero-action]');
  heroAction.href = '/dashboard';
  heroAction.firstChild.textContent = 'Open dashboard ';
}).catch(() => {
  // Public links remain available without a session or an API connection.
});
