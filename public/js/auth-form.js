import { authRequest } from './api.js';

const form = document.querySelector('[data-auth]');
const submit = form.querySelector('[type="submit"]');
const errorMessage = form.querySelector('[data-error]');
submit.disabled = false;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  errorMessage.textContent = '';
  submit.disabled = true;
  form.setAttribute('aria-busy', 'true');

  try {
    const body = Object.fromEntries(new FormData(form));
    await authRequest(form.dataset.auth, { method: 'POST', body });
    location.replace('/dashboard');
  } catch (error) {
    errorMessage.textContent = error.message;
    submit.disabled = false;
  } finally {
    form.removeAttribute('aria-busy');
  }
});
