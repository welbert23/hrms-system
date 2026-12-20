/* ============================================================
   MODULE: 85-audit.js
   System activity log
   ============================================================ */

const auditFilters = { q: '', limit: '200' };

async function renderAudit() {
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Activity log</h3><p>Every sign-in and data change recorded by the system</p></div>
        <div class="card-actions"><button class="btn ghost sm" onclick="exportAudit()">Export CSV</button></div>
      </div>
      <div class="toolbar">
        <div class="search">
          <svg viewBox="0 0 24 24"><path d="M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>
          <input class="input" id="auditSearch" placeholder="Search user, action or detail..." value="${attr(auditFilters.q)}">
        </div>
        <select class="select" id="auditLimit" onchange="auditLimitChange()">
          ${['50', '100', '200', '500'].map(n => `<option value="${n}" ${n === auditFilters.limit ? 'selected' : ''}>Last ${n} entries</option>`).join('')}
        </select>
        <div class="grow"></div>
        <div class="muted small" id="auditCount"></div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Detail</th><th>IP</th></tr></thead>
          <tbody id="auditRows"><tr><td colspan="5"><div class="table-empty">Loading...</div></td></tr></tbody>
        </table>
      </div>
    </div>`;
  el('auditSearch').addEventListener('input', debounce(e => {
    auditFilters.q = e.target.value.trim();
    refreshAudit();
  }, 300));
  refreshAudit();
}

async function refreshAudit() {
  const tbody = el('auditRows');
  if (!tbody) return;
  try {
    const data = await api('audit', { query: auditFilters });
    el('auditCount').textContent = data.rows.length + ' entries';
    if (!data.rows.length) {
      tbody.innerHTML = `<tr><td colspan="5"><div class="table-empty">No log entries match.</div></td></tr>`;
      return;
    }
    tbody.innerHTML = data.rows.map(a => `
      <tr>
        <td class="nowrap muted small">${fmtDateTime(a.created_at)}</td>
        <td><div class="person">${avatarHtml(a.username, 'sm')}<span class="strong">${esc(a.username)}</span></div></td>
        <td><span class="badge ${a.action.startsWith('login_failed') ? 'red' : a.action.startsWith('employee') ? 'blue' : a.action.startsWith('payroll') || a.action.startsWith('payslip') ? 'green' : 'gray'} plain">${esc(a.action)}</span></td>
        <td class="muted">${esc(a.detail || '\u2014')}</td>
        <td class="muted small mono">${esc(a.ip || '\u2014')}</td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5"><div class="table-empty">${esc(err.message)}</div></td></tr>`;
  }
}

function auditLimitChange() {
  auditFilters.limit = el('auditLimit').value;
  refreshAudit();
}

async function exportAudit() {
  try {
    const data = await api('audit', { query: auditFilters });
    exportCsv('activity-log.csv', ['When', 'User', 'Action', 'Detail', 'IP'],
      data.rows.map(a => [a.created_at, a.username, a.action, a.detail, a.ip]));
  } catch (err) { toast(err.message, 'err'); }
}
