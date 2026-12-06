import { authRequest } from './api.js';

const logout = document.querySelector('[data-logout]');
const errorMessage = document.querySelector('[data-logout-error]');

logout.addEventListener('click', async () => {
  if (logout.disabled) return;
  logout.disabled = true;
  errorMessage.textContent = '';
  try {
    await authRequest('logout', { method: 'POST' });
    location.replace('/');
  } catch (error) {
    errorMessage.textContent = error.message;
    logout.disabled = false;
  }
});

window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) location.reload();
});
