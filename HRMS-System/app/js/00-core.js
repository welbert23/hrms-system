/* ============================================================
   MODULE: 00-core.js
   Helpers, state, API client, UI primitives (toast / modal / badges)
   ============================================================ */

const TOKEN_KEY = 'hrms_token_v1';
const SESSION_KEY = 'hrms_session_v1';

const state = {
  session: null,
  permissions: [],
  settings: {},
  lookups: { departments: [], positions: [], branches: [], employees: [], leave_types: [], shifts: [], roles: [] },
};

/* ---------------------------------------------------------- selectors */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const el = id => document.getElementById(id);

/* ------------------------------------------------------------ escaping */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function attr(value) { return esc(value); }

/* --------------------------------------------------------------- api */
async function api(action, options = {}) {
  const { body, query } = options;
  if (!API_BASE) {
    throw new Error('API is not configured. On GitHub Pages set window.HRMS_API_URL or open with ?api=https://YOUR-TUNNEL/api.php. For full local run use START-HRMS.bat.');
  }
  let url = API_BASE + '?action=' + encodeURIComponent(action);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url += '&' + encodeURIComponent(key) + '=' + encodeURIComponent(value);
    }
  }
  const headers = { 'Accept': 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers['X-HRMS-Token'] = token;

  let response;
  try {
    response = await fetch(url, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: body !== undefined ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error('Cannot reach the server. Is the PHP API running?');
  }

  let data;
  try { data = await response.json(); }
  catch (err) {
    const preview = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
    const hint = response.status === 404
      ? 'API endpoint not found. Check API URL (?api=... or app/js/00-api-url.js).'
      : 'Server returned a non-JSON response. Make sure the PHP API is running and API URL points to api.php.';
    throw new Error(preview ? `${hint} (${preview})` : hint);
  }

  if (!data || data.ok !== true) {
    if (response.status === 401) hardLogout();
    throw new Error((data && data.error) || 'Request failed.');
  }
  return data;
}

/* ------------------------------------------------------------ session */
function session() { return state.session; }
function hasPermission(permission) { return state.permissions.includes(permission); }
function hasAnyPermission(list) { return list.some(p => hasPermission(p)); }
function isSuperadmin() { return session()?.role === 'superadmin'; }
function myEmployeeId() { return session()?.employee_id || null; }

const ROLE_LABEL = {
  superadmin: 'Superadmin',
  hr_manager: 'HR Manager',
  manager: 'Manager',
  employee: 'Employee',
};

function roleLabel(role) { return ROLE_LABEL[role] || role || ''; }

/* --------------------------------------------------------- formatting */
function money(value) {
  const n = Number(value || 0);
  return '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(value) {
  if (!value) return '\u2014';
  const d = new Date(String(value).length <= 10 ? value + 'T00:00:00' : value);
  if (isNaN(d)) return '\u2014';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function fmtDateShort(value) {
  if (!value) return '\u2014';
  const d = new Date(String(value).length <= 10 ? value + 'T00:00:00' : value);
  if (isNaN(d)) return '\u2014';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function fmtDateTime(value) {
  if (!value) return '\u2014';
  const d = new Date(String(value).replace(' ', 'T'));
  if (isNaN(d)) return '\u2014';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
    ' \u00B7 ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}
function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function daysBetween(start, end) {
  if (!start || !end) return 0;
  return Math.round((new Date(end + 'T00:00:00') - new Date(start + 'T00:00:00')) / 86400000) + 1;
}
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/* ------------------------------------------------------------- avatar */
const AVATAR_COLORS = ['#f97316', '#2563eb', '#16a34a', '#7c3aed', '#db2777', '#0891b2', '#ca8a04', '#dc2626'];
function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}
function colorFor(name) {
  let sum = 0;
  for (const ch of String(name || '')) sum += ch.charCodeAt(0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}
function avatarHtml(name, cls = '') {
  return `<div class="avatar ${cls}" style="background:${colorFor(name)}">${esc(initials(name))}</div>`;
}

/* -------------------------------------------------------------- toast */
let toastTimer = null;
function toast(message, type = 'ok') {
  const box = el('toast');
  if (!box) return;
  el('toastTxt').textContent = message;
  box.classList.toggle('err', type === 'err');
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3200);
}

/* -------------------------------------------------------------- modal */
let _confirmAction = null;
function openModal(html, options = {}) {
  const box = el('modalBox');
  box.className = 'modal' + (options.wide ? ' wide' : '') + (options.xwide ? ' xwide' : '');
  box.innerHTML = html;
  $$('select', box).forEach(sel => { sel.dataset.prev = sel.value; });
  el('overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
  setTimeout(() => {
    const first = box.querySelector('input:not([type=hidden]),select,textarea,button');
    if (first && options.focus !== false) first.focus();
  }, 40);
}
function closeModal() {
  el('overlay').classList.remove('open');
  el('modalBox').innerHTML = '';
  document.body.style.overflow = '';
  _confirmAction = null;
}
function confirmAction(message, onYes, options = {}) {
  _confirmAction = onYes;
  openModal(`
    <div class="modal-head">
      <div>
        <h3>${esc(options.title || 'Please confirm')}</h3>
        <p>This action may not be reversible.</p>
      </div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body"><div class="alert ${options.danger ? 'danger' : 'warn'}">${message}</div></div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn ${options.danger ? 'danger' : ''}" onclick="runConfirm()">${esc(options.yes || 'Confirm')}</button>
    </div>`);
  return false;
}
function runConfirm() {
  const fn = _confirmAction;
  closeModal();
  if (typeof fn === 'function') fn();
}

/* ------------------------------------------------------------- badges */
const STATUS_MAP = {
  Active: 'green', 'On Leave': 'amber', Resigned: 'gray', Terminated: 'red', Inactive: 'gray', Archived: 'gray',
  Present: 'green', Late: 'amber', Absent: 'red', 'Half Day': 'blue', Leave: 'purple', Holiday: 'gray',
  Pending: 'amber', Approved: 'green', Rejected: 'red', Cancelled: 'gray',
  Draft: 'gray', Processed: 'blue', Released: 'green',
  'Full-time': 'blue', 'Part-time': 'purple', Contract: 'amber', Intern: 'gray',
};
function statusBadge(status) {
  if (!status) return '';
  const cls = STATUS_MAP[status] || 'gray';
  return `<span class="badge ${cls}">${esc(status)}</span>`;
}
function boolBadge(value, yes = 'Paid', no = 'Unpaid') {
  return value ? `<span class="badge green">${esc(yes)}</span>` : `<span class="badge gray">${esc(no)}</span>`;
}

/* -------------------------------------------------------------- forms */
function field(label, input, options = {}) {
  return `<div class="${options.full ? 'full' : ''}">
    <label class="lbl">${esc(label)}${options.required ? ' <span class="req">*</span>' : ''}</label>
    ${input}
    ${options.hint ? `<div class="hint">${esc(options.hint)}</div>` : ''}
  </div>`;
}
function inputHtml(name, value = '', options = {}) {
  return `<input class="input" name="${attr(name)}" id="f_${attr(name)}" type="${attr(options.type || 'text')}"
    value="${attr(value)}" ${options.placeholder ? `placeholder="${attr(options.placeholder)}"` : ''}
    ${options.required ? 'required' : ''} ${options.readonly ? 'readonly' : ''} ${options.min ? `min="${attr(options.min)}"` : ''}
    ${options.max ? `max="${attr(options.max)}"` : ''} ${options.step ? `step="${attr(options.step)}"` : ''}>`;
}
function textareaHtml(name, value = '', options = {}) {
  return `<textarea class="textarea" name="${attr(name)}" id="f_${attr(name)}" ${options.placeholder ? `placeholder="${attr(options.placeholder)}"` : ''}>${esc(value)}</textarea>`;
}
function selectHtml(name, options, selected, config = {}) {
  const add = config.add;
  let onchange = config.onchange || '';
  if (add) {
    const after = config.after ? `,()=>{${config.after}()}` : '';
    onchange = `inlineAddPick(this,'${attr(name)}'${after})`;
  }
  return `<select class="select" name="${attr(name)}" id="f_${attr(name)}"
      ${onchange ? `onchange="${attr(onchange)}"` : ''} ${config.after ? `data-after="${attr(config.after)}"` : ''}>
    ${config.placeholder ? `<option value="">${esc(config.placeholder)}</option>` : ''}
    ${options.map(o => {
      const value = typeof o === 'object' ? o.value : o;
      const label = typeof o === 'object' ? o.label : o;
      return `<option value="${attr(value)}" ${String(value) === String(selected ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('')}
    ${add ? `<option value="__new__">${esc(add.label || '+ Add new...')}</option>` : ''}
  </select>` + (add ? inlineAddRow(name, add) : '');
}

/* Inline "+ Add ..." behavior shared by department / position selects.
   The select carries a sentinel option, choosing it reveals a one-line create
   form, and the created record becomes selected. */
function inlineAddRow(name, config = {}) {
  const kind = config.kind || '';
  const noun = kind === 'department' ? 'department'
    : kind === 'position' ? 'position'
      : kind === 'branch' ? 'branch' : 'option';
  return `<div class="inline-add" id="f_${attr(name)}_add" data-kind="${attr(kind)}" style="display:none">
    <input class="input" id="f_${attr(name)}_add_input" placeholder="${attr(config.placeholder || ('New ' + noun + ' name'))}"
      onkeydown="inlineAddKey(event,'${attr(name)}')">
    <button type="button" class="btn sm" id="f_${attr(name)}_add_btn" onclick="commitInlineAdd('${attr(name)}')">Add</button>
    <button type="button" class="btn ghost sm" onclick="cancelInlineAdd('${attr(name)}')">Cancel</button>
  </div>`;
}

function inlineAddPick(select, name, after) {
  const box = el('f_' + name + '_add');
  if (select.value === '__new__') {
    select.value = select.dataset.prev !== undefined ? select.dataset.prev : (select.options[0]?.value || '');
    if (box) {
      box.style.display = 'flex';
      const input = el('f_' + name + '_add_input');
      if (input) { input.value = ''; input.focus(); }
    }
  } else {
    select.dataset.prev = select.value;
    if (box) box.style.display = 'none';
  }
  if (typeof after === 'function') after();
}

function inlineAddKey(event, name) {
  if (event.key === 'Enter') { event.preventDefault(); commitInlineAdd(name); }
  else if (event.key === 'Escape') { event.preventDefault(); cancelInlineAdd(name); }
}

function cancelInlineAdd(name) {
  const box = el('f_' + name + '_add');
  const input = el('f_' + name + '_add_input');
  if (box) box.style.display = 'none';
  if (input) input.value = '';
  el('f_' + name)?.focus();
}

function inlineOptionsFor(kind, selectedId, departmentId) {
  if (kind === 'department') {
    return '<option value="">\u00B7 none \u00B7</option>' + state.lookups.departments.map(d =>
      `<option value="${attr(d.id)}" ${String(d.id) === String(selectedId ?? '') ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
  }
  if (kind === 'branch') {
    return '<option value="">\u00B7 none \u00B7</option>' + state.lookups.branches.map(b =>
      `<option value="${attr(b.id)}" ${String(b.id) === String(selectedId ?? '') ? 'selected' : ''}>${esc(b.name)}${b.code ? ' (' + esc(b.code) + ')' : ''}</option>`).join('');
  }
  const list = state.lookups.positions.filter(p => !departmentId || p.department_id === departmentId);
  return '<option value="">\u00B7 none \u00B7</option>' + list.map(p =>
    `<option value="${attr(p.id)}" ${String(p.id) === String(selectedId ?? '') ? 'selected' : ''}>${esc(p.title)}</option>`).join('');
}

async function commitInlineAdd(name) {
  const box = el('f_' + name + '_add');
  const input = el('f_' + name + '_add_input');
  const select = el('f_' + name);
  if (!box || !select) return;
  const kind = box.dataset.kind;
  const label = kind === 'department' ? 'Department'
    : kind === 'position' ? 'Position'
      : kind === 'branch' ? 'Branch' : 'Option';
  const value = (input?.value || '').trim();
  if (!value) { toast(`Enter a ${label.toLowerCase()} name.`, 'err'); input?.focus(); return; }

  const deptId = kind === 'position' ? (el('f_department_id')?.value || '') : '';
  const duplicate = kind === 'department'
    ? state.lookups.departments.some(d => d.name.toLowerCase() === value.toLowerCase())
    : kind === 'branch'
      ? state.lookups.branches.some(b => b.name.toLowerCase() === value.toLowerCase())
      : state.lookups.positions.some(p => p.title.toLowerCase() === value.toLowerCase()
          && String(p.department_id || '') === String(deptId));
  if (duplicate) { toast(`That ${label.toLowerCase()} already exists.`, 'err'); return; }

  const button = el('f_' + name + '_add_btn');
  btnLoading(button, true, 'Adding...');
  try {
    let id;
    if (kind === 'department') {
      id = (await api('department-save', { body: { name: value } })).id;
    } else if (kind === 'position') {
      id = (await api('position-save', { body: { title: value, department_id: deptId } })).id;
    } else if (kind === 'branch') {
      id = (await api('branch-save', { body: { name: value } })).id;
    } else {
      throw new Error('Unknown add type.');
    }
    await loadLookups(true);
    select.innerHTML = inlineOptionsFor(kind, id, deptId);
    select.dataset.prev = id;
    select.value = id;
    cancelInlineAdd(name);
    if (select.dataset.after) {
      const handler = window[select.dataset.after];
      if (typeof handler === 'function') handler();
    }
    toast(`${label} added \u00B7 ${value}`);
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btnLoading(button, false);
  }
}
function formValues(scope = el('modalBox')) {
  const out = {};
  $$('input,select,textarea', scope).forEach(input => {
    if (!input.name) return;
    if (input.type === 'checkbox') out[input.name] = input.checked;
    else out[input.name] = input.value;
  });
  return out;
}
function btnLoading(button, loading, text = 'Saving...') {
  if (!button) return;
  if (loading) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="tiny">${esc(text)}</span>`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
  }
}

/* ------------------------------------------------------------ exports */
function exportCsv(filename, headers, rows) {
  const quote = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
  const lines = [headers.map(quote).join(',')].concat(rows.map(row => row.map(quote).join(',')));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

/* ------------------------------------------------------------ lookups */
async function loadLookups(force = false) {
  if (!force && state.lookups.departments.length) return state.lookups;
  const data = await api('lookups');
  state.lookups = {
    departments: data.departments || [],
    positions: data.positions || [],
    branches: data.branches || [],
    employees: data.employees || [],
    leave_types: data.leave_types || [],
    shifts: data.shifts || [],
    roles: data.roles || [],
  };
  return state.lookups;
}
function deptName(id) {
  return (state.lookups.departments.find(d => d.id === id) || {}).name || '\u2014';
}
function positionName(id) {
  return (state.lookups.positions.find(p => p.id === id) || {}).title || '\u2014';
}
function employeeOptions(excludeId = '', allLabel = '') {
  const items = state.lookups.employees
    .filter(e => e.id !== excludeId)
    .map(e => ({ value: e.id, label: `${e.last_name}, ${e.first_name} (${e.emp_code})` }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function departmentOptions(allLabel = '') {
  const items = state.lookups.departments.map(d => ({ value: d.id, label: d.name }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function branchOptions(allLabel = '') {
  const items = state.lookups.branches.map(b => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function leaveTypeOptions(allLabel = '') {
  const items = state.lookups.leave_types.map(t => ({ value: t.id, label: t.name }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function shiftOptions(allLabel = '') {
  const items = state.lookups.shifts.map(s => ({
    value: s.id,
    label: s.time_in && s.time_out ? `${s.name} (${s.time_in}-${s.time_out})` : s.name,
  }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function userOptions(users = [], allLabel = '') {
  const items = users.map(u => ({
    value: u.id,
    label: `${u.name || u.username}${u.employee ? ' · ' + u.employee : ''}`,
  }));
  if (allLabel) items.unshift({ value: '', label: allLabel });
  return items;
}
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const headers = (rows.shift() || []).map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.filter(r => r.some(c => String(c).trim() !== ''))
    .map(r => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? '').trim()])));
}

/* --------------------------------------------------------------- misc */
function emptyBlock(message, icon = 'M9 12h6M12 9v6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z') {
  return `<div class="card-empty"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg><div>${esc(message)}</div></div>`;
}
function debounce(fn, wait = 250) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}
function sortLabel(text, active) {
  return text + (active ? ' ▾' : '');
}

