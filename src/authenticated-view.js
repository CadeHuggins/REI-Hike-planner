const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const views = join(__dirname, 'views');
const header = readFileSync(join(views, 'authenticated-header.html'), 'utf8');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

function authenticatedView(html, { name }, active) {
  const fields = {
    dashboard: active === 'dashboard' ? ' aria-current="page"' : '',
    trips: active === 'trips' ? ' aria-current="page"' : '',
    account: escapeHtml(name)
  };
  const navigation = header.replace(/<!-- header:(\w+) -->/g, (_match, field) => fields[field]);
  return html.replace('<!-- authenticated:header -->', () => navigation);
}

module.exports = { authenticatedView, escapeHtml };
