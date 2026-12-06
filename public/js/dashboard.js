import { authRequest } from './api.js';
import './authenticated-header.js';

const welcome = document.querySelector('[data-welcome]');
const errorMessage = document.querySelector('[data-error]');

async function showAccount() {
  try {
    const { user } = await authRequest('me');
    welcome.textContent = `Welcome, ${user.name}.`;
  } catch (error) {
    if (error.status === 401) {
      location.replace('/login');
    } else {
      errorMessage.textContent = error.message;
    }
  }
}

void showAccount();
