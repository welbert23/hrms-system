/* ============================================================
   MODULE: 99-init.js
   Boot sequence, clock, sidebar, global key handlers
   ============================================================ */

function toggleSidebar(force) {
  const sidebar = el('sidebar');
  const scrim = el('sideScrim');
  if (!sidebar) return;
  const open = force === undefined ? !sidebar.classList.contains('open') : !!force;
  sidebar.classList.toggle('open', open);
  scrim.classList.toggle('open', open);
}

function startClock() {
  const tick = () => {
    const node = el('clock');
    if (!node) return;
    const now = new Date();
    node.textContent = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' \u00B7 ' +
      now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 15000);
}

async function initApp() {
  startClock();

  // Public settings power the sign-in screen before authentication.
  try {
    const boot = await api('bootstrap');
    state.settings = boot.settings || {};
    const company = state.settings.company_name || 'Fightyard HRMS';
    el('loginCompany').textContent = company;
    document.title = company;
  } catch (err) {
    const box = el('loginErr');
    const msg = err && err.message ? err.message : 'Cannot connect to server.';
    const isConfig = /not configured|non-json|endpoint not found|cannot reach|php api/i.test(msg);
    box.innerHTML = isConfig
      ? esc(msg) + '<br><small class="muted">GitHub Pages is UI-only. For full system run START-HRMS.bat locally, or open with ?api=https://YOUR-API/api.php.</small>'
      : esc(msg);
    box.style.display = 'block';
  }

  // Keyboard: Escape closes modals, Enter signs in.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && el('overlay')?.classList.contains('open')) closeModal();
  });
  ['logUser', 'logPass'].forEach(id => {
    el(id)?.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); doLogin(); }
    });
  });

  window.addEventListener('hashchange', () => {
    const key = (location.hash || '').replace('#', '');
    if (key && NAV.some(n => n.key === key) && key !== currentPage) go(key, false);
  });

  // Keep the clock honest when the laptop sleeps.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) startClock(); });

  await bootAuth();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
