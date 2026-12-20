/* ============================================================
   MODULE: 10-router-auth.js
   Login / logout + sidebar navigation / routing
   ============================================================ */

const NAV = [
  { key: 'dashboard',   label: 'Dashboard',    group: 'Overview', perm: 'dashboard.view',
    icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
  { key: 'employees',   label: 'Employees',    group: 'People', perm: 'employees.view',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  { key: 'departments', label: 'Departments',  group: 'People', perm: 'departments.view',
    icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1' },
  { key: 'attendance',  label: 'Attendance',   group: 'People', perm: 'attendance.view',
    icon: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
  { key: 'leave',       label: 'Leave',        group: 'People', perm: 'leave.view',
    icon: 'M8 2v4M16 2v4M3 9h18M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 14l2 2 4-4' },
  { key: 'payroll',     label: 'Payroll',      group: 'People', perm: 'payroll.view',
    icon: 'M8 19V5h4a4 4 0 1 1 0 8H8M6 8h12M6 12h12' },
  { key: 'features',    label: 'HR Tools',     group: 'Insights', perms: ['employees.view', 'attendance.view', 'payroll.view', 'departments.view', 'settings.manage'],
    icon: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z' },
  { key: 'reports',     label: 'Reports',      group: 'Insights', perm: 'reports.view',
    icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  { key: 'users',       label: 'User Accounts', group: 'System', perm: 'users.manage',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6' },
  { key: 'security',    label: 'Security',      group: 'System', superadmin: true,
    icon: 'M12 3l8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3zM9 12l2 2 4-4' },
  { key: 'archive',     label: 'Data Archive',  group: 'System', superadmin: true,
    icon: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4' },
  { key: 'audit',       label: 'Activity Log', group: 'System', perm: 'audit.view',
    icon: 'M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01' },
  { key: 'settings',    label: 'Settings',     group: 'System', perm: 'settings.manage',
    icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z' },
];

const TITLES = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  departments: 'Branches, Departments & Positions',
  attendance: 'Attendance',
  leave: 'Leave Management',
  payroll: 'Payroll',
  features: 'HR Tools, compliance and extra modules',
  reports: 'Reports',
  users: 'User Accounts',
  security: 'Security',
  archive: 'Data Archive',
  audit: 'Activity Log',
  settings: 'System Settings',
};
const CRUMBS = {
  dashboard: 'Overview of your organisation',
  employees: 'Employee directory and records',
  departments: 'Branches, teams, positions and reporting lines',
  attendance: 'Daily time logs (HR/admin encoded)',
  leave: 'Requests, approvals and balances',
  payroll: 'Pay periods, payslips and deductions',
  reports: 'Headcount, attendance and payroll summaries',
  users: 'Accounts, roles and permissions',
  security: 'Failed sign-ins and IP blocking',
  archive: 'Export or purge historical records',
  audit: 'Everything that happened in the system',
  settings: 'Company profile and payroll rules',
};

let currentPage = '';

function navAllowed(item) {
  if (item.superadmin) return isSuperadmin();
  if (item.perms) return item.perms.some(p => hasPermission(p));
  return hasPermission(item.perm);
}

function renderNav() {
  const nav = el('nav');
  if (!nav) return;
  let html = '';
  let group = '';
  for (const item of NAV) {
    if (!navAllowed(item)) continue;
    if (item.group !== group) {
      group = item.group;
      html += `<div class="nav-label">${esc(group)}</div>`;
    }
    html += `<div class="nav-item ${item.key === currentPage ? 'active' : ''}" data-key="${item.key}" onclick="go('${item.key}')">
      <svg viewBox="0 0 24 24"><path d="${item.icon}"/></svg>${esc(item.label)}</div>`;
  }
  nav.innerHTML = html;
}

function go(key, updateHash = true) {
  const item = NAV.find(n => n.key === key);
  if (!item || !navAllowed(item)) {
    const fallback = NAV.find(n => navAllowed(n));
    if (!fallback) {
      el('pageTitle').textContent = 'No access';
      el('content').innerHTML = emptyBlock('Your account has no page access. Ask a Superadmin to update your role.', 'M12 9v4M12 17h.01M10.29 3.86l-8.2 14.14A2 2 0 0 0 3.82 21h16.36a2 2 0 0 0 1.73-3L13.73 3.86a2 2 0 0 0-3.44 0z');
      return;
    }
    key = fallback.key;
  }

  currentPage = key;
  renderNav();
  el('pageTitle').textContent = TITLES[key] || key;
  el('pageCrumb').textContent = CRUMBS[key] || '';
  if (updateHash && location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
  toggleSidebar(false);
  window.scrollTo({ top: 0, behavior: 'smooth' });

  const content = el('content');
  content.innerHTML = '<div class="card"><div class="card-empty">Loading...</div></div>';

  const renderers = {
    dashboard: renderDashboard,
    employees: renderEmployees,
    departments: renderDepartments,
    attendance: renderAttendance,
    leave: renderLeave,
    payroll: renderPayroll,
    features: renderFeatures,
    reports: renderReports,
    users: renderUsers,
    security: renderSecurity,
    archive: renderArchive,
    audit: renderAudit,
    settings: renderSettings,
  };

  Promise.resolve(renderers[key]())
    .catch(err => {
      console.error('[HRMS] page render failed:', err);
      content.innerHTML = `<div class="card"><div class="card-empty">
        <div class="alert danger" style="text-align:left">${esc(err.message || 'Cannot load this page.')}</div>
        <button class="btn ghost" onclick="go('${key}',false)">Try again</button>
      </div></div>`;
    });
}

function requireAccess(permission, message = 'You do not have permission to do that.') {
  if (hasPermission(permission)) return true;
  toast(message, 'err');
  return false;
}

function toggleUserMenu(e) {
  if (e) e.stopPropagation();
  const pop = el('userMenuPop');
  const btn = el('topAvatarBtn');
  if (!pop) return;
  const open = pop.classList.toggle('open');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function closeUserMenu() {
  el('userMenuPop')?.classList.remove('open');
  el('topAvatarBtn')?.setAttribute('aria-expanded', 'false');
}
document.addEventListener('click', (e) => {
  const menu = el('userMenu');
  if (menu && !menu.contains(e.target)) closeUserMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeUserMenu();
});

/* --------------------------------------------------------------- auth */
function showApp() {
  el('login').style.display = 'none';
  el('app').classList.add('ready');

  const s = session();
  const name = s?.name || s?.username || '-';
  const role = roleLabel(s?.role);
  const av = initials(name);
  const bg = colorFor(name);

  const topBtn = el('topAvatarBtn');
  if (topBtn) { topBtn.textContent = av; topBtn.style.background = bg; topBtn.title = `${name} · ${role}`; }
  const menuAvatar = el('menuAvatar');
  if (menuAvatar) { menuAvatar.textContent = av; menuAvatar.style.background = bg; }
  const menuName = el('menuName');
  if (menuName) menuName.textContent = name;
  const menuRole = el('menuRole');
  if (menuRole) menuRole.textContent = role;

  const company = state.settings.company_name || 'Fightyard HRMS';
  el('brandCompany').textContent = company.length > 22 ? company.slice(0, 22) + '...' : company;
  document.title = company;

  renderNav();
  const fromHash = (location.hash || '').replace('#', '');
  go(NAV.some(n => n.key === fromHash) ? fromHash : 'dashboard', false);
}

function showLogin() {
  closeUserMenu();
  el('app').classList.remove('ready');
  el('login').style.display = 'flex';
  el('logPass').value = '';
  setTimeout(() => el('logUser').focus(), 60);
}

function hardLogout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
  state.session = null;
  state.permissions = [];
  closeModal();
  showLogin();
}

async function doLogin() {
  const username = el('logUser').value.trim();
  const password = el('logPass').value;
  const errBox = el('loginErr');
  const button = el('loginBtn');
  errBox.style.display = 'none';

  if (!username || !password) {
    errBox.textContent = 'Username and password are required.';
    errBox.style.display = 'block';
    return;
  }

  button.disabled = true;
  button.textContent = 'Signing in...';
  try {
    const data = await api('login', { body: { username, password } });
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
    state.session = data.session;
    state.permissions = data.permissions || [];
    state.settings = data.settings || {};
    await loadLookups(true).catch(() => {});
    showApp();
    toast(`Welcome back, ${data.session.name.split(' ')[0]}!`);
  } catch (err) {
    const msg = err.message || 'Sign in failed.';
    const isConfig = /not configured|non-json|endpoint not found|cannot reach|php api/i.test(msg);
    if (isConfig) {
      errBox.innerHTML = esc(msg) + '<br><small class="muted">GitHub Pages is UI-only. For full system run START-HRMS.bat locally, or open with ?api=https://YOUR-API/api.php (HTTPS tunnel to your PHP API).</small>';
    } else {
      errBox.textContent = msg;
    }
    errBox.style.display = 'block';
    el('logPass').select();
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in';
  }
}

async function doLogout() {
  try { await api('logout', { body: {} }); } catch (e) { /* token may already be expired */ }
  hardLogout();
  toast('Signed out.');
}

function openChangePassword() {
  openModal(`
    <div class="modal-head">
      <div><h3>Change password</h3><p>Update your password. This signs your other sessions out.</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Current password', inputHtml('current_password', '', { type: 'password', required: true }), { required: true, full: true })}
        ${field('New password', inputHtml('new_password', '', { type: 'password', required: true }), { required: true, hint: 'At least 8 characters.' })}
        ${field('Confirm new password', inputHtml('confirm_password', '', { type: 'password', required: true }), { required: true })}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="pwSaveBtn" onclick="savePasswordChange()">Update password</button>
    </div>`);
}

async function savePasswordChange() {
  const values = formValues(el('modalBox'));
  if (!values.current_password || !values.new_password || !values.confirm_password) {
    toast('Complete all password fields.', 'err'); return;
  }
  if (values.new_password.length < 8) { toast('New password must be at least 8 characters.', 'err'); return; }
  if (values.new_password !== values.confirm_password) { toast('New password and confirmation do not match.', 'err'); return; }
  const btn = el('pwSaveBtn');
  btnLoading(btn, true);
  try {
    const data = await api('change-password', { body: values });
    if (data.token) localStorage.setItem(TOKEN_KEY, data.token);
    if (data.session) {
      state.session = data.session;
      localStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
    }
    closeModal();
    toast('Password updated.');
  } catch (err) {
    toast(err.message, 'err');
    btnLoading(btn, false);
  }
}

/* ---------------------------------------------------------------- boot */
async function bootAuth() {
  el('loginCompany').textContent = 'Fightyard HRMS';
  const token = localStorage.getItem(TOKEN_KEY);
  const cached = localStorage.getItem(SESSION_KEY);

  if (token && cached) {
    try {
      const data = await api('me');
      state.session = data.session;
      state.permissions = data.permissions || [];
      state.settings = data.settings || {};
      localStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
      await loadLookups(true).catch(() => {});
      showApp();
      return;
    } catch (err) {
      if (err && err.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(SESSION_KEY);
      } else {
        showLogin();
        const box = el('loginErr');
        if (box) { box.textContent = (err && err.message ? err.message : 'Cannot connect to the server.') + ' (saved session kept)'; box.style.display='block'; }
        return;
      }
    }
  }
  showLogin();
}
