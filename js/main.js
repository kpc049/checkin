// App start-up and hash router.
import * as store from './store.js';
import { requestPersist } from './db.js';
import { h, mount } from './ui.js';
import { renderWizard } from './wizard.js';
import { renderTrends } from './trends.js';
import { renderHome, renderHistory, renderSession, renderEvents, renderMore, renderDoctor } from './screens.js';

const root = document.getElementById('app');
const navigate = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [page, id] = parts;
  const full = page === 'checkin' || page === 'doctor';
  document.body.classList.toggle('no-tabs', full);
  const tab = { '': 'home', trends: 'trends', history: 'history', session: 'history', events: 'events', more: 'more', doctor: 'more' }[page] || 'home';
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
  window.scrollTo(0, 0);
  try {
    switch (page) {
      case 'checkin': return renderWizard(root, id, navigate);
      case 'trends': return renderTrends(root, navigate);
      case 'history': return renderHistory(root, navigate);
      case 'session': return renderSession(root, id, navigate);
      case 'events': return renderEvents(root, navigate);
      case 'more': return renderMore(root, navigate);
      case 'doctor': return renderDoctor(root, navigate);
      default: return renderHome(root, navigate);
    }
  } catch (err) {
    console.error(err);
    mount(root, h('h1', {}, 'Something went wrong'), h('p', {}, String(err && err.message)), h('a', { href: '#/' }, 'Go home'));
  }
}

async function start() {
  try {
    await store.load();
  } catch (err) {
    mount(root, h('h1', {}, 'Storage unavailable'), h('p', {}, 'This browser blocked local storage (private browsing can do this). ' + (err?.message || '')));
    return;
  }
  requestPersist();
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('SW registration failed', e));
  }
}
start();
