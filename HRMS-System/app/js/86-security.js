/* ============================================================
   MODULE: 86-security.js
   Superadmin security monitor: failed sign-ins and IP blocking
   ============================================================ */

let secQ = '';
let secPage = 1;
let secPages = 1;
let secData = null;
let _secRequest = 0;

function fmtEpoch(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return '\u2014';
  return new Date(n * 1000).toLocaleString('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

async function renderSecurity() {
  if (!isSuperadmin()) {
    el('content').innerHTML = '<div class="card"><div class="card-empty">Only a Superadmin can open Security.</div></div>';
    return;
  }
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Security</h3><p>Failed sign-ins, short-term lockouts and blocked IP addresses</p></div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="loadSecurity()">Refresh</button>
          <button class="btn" onclick="openBlockIpForm()"><svg viewBox="0 0 24 24"><path d="M12 3l8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3z"/></svg>Block IP</button>
        </div>
      </div>
      <div class="toolbar">
        <div class="search">
          <svg viewBox="0 0 24 24"><path d="M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>
          <input class="input" id="secSearch" placeholder="Search username or IP..." value="${attr(secQ)}">
        </div>
        <div class="grow"></div>
        <div class="chip-row" id="secStats"></div>
      </div>
      <div id="secBody"><div class="card-empty">Loading security data...</div></div>
    </div>`;

  el('secSearch').addEventListener('input', debounce(e => {
    secQ = e.target.value.trim();
    secPage = 1;
    loadSecurity();
  }, 300));

  loadSecurity();
}

async function loadSecurity() {
  const request = ++_secRequest;
  try {
    const data = await api('security', { query: { q: secQ, page: secPage, limit: 100 } });
    if (request !== _secRequest) return;
    secData = data;
    secPages = data.pages || 1;
    drawSecurity();
  } catch (err) {
    const body = el('secBody');
    if (body) body.innerHTML = `<div class="card-empty"><div class="alert danger" style="text-align:left">${esc(err.message)}</div></div>`;
  }
}

function drawSecurity() {
  const body = el('secBody');
  if (!body || !secData) return;
  const d = secData;
  const locked = d.attempts.filter(a => a.locked).length;
  const activeBlocks = d.blocks.filter(b => b.active).length;
  el('secStats').innerHTML = `
    <span class="chip">Locked now: <b>${locked}</b></span>
    <span class="chip">Blocked IPs: <b>${activeBlocks}</b></span>
    <span class="chip mono">You: ${esc(d.current_ip || '\u2014')}</span>`;

  const attempts = d.attempts.length ? d.attempts.map(a => `
    <tr>
      <td class="mono">${esc(a.username)}</td>
      <td class="mono">${esc(a.ip)}</td>
      <td class="right">${a.fails}</td>
      <td class="nowrap muted small">${fmtEpoch(a.last_fail)}</td>
      <td>${a.locked ? '<span class="badge red plain">Locked</span>' : '<span class="badge amber plain">Watching</span>'}</td>
      <td class="actions"><div class="row-actions">
        <button class="btn ghost xs" onclick="unblockIp('${attr(a.ip)}')">Clear</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="6"><div class="table-empty">No failed sign-ins in the last 24 hours.</div></td></tr>`;

  const blocks = d.blocks.length ? d.blocks.map(b => `
    <tr>
      <td class="mono">${esc(b.ip)}</td>
      <td class="muted small">${esc(b.reason || '\u2014')}</td>
      <td class="muted small">${esc(b.blocked_by || '\u2014')}</td>
      <td class="nowrap muted small">${fmtDate(String(b.created_at || '').slice(0, 10))}</td>
      <td>${b.permanent ? '<span class="badge red plain">Permanent</span>' : b.active ? `<span class="badge amber plain">Until ${fmtEpoch(b.blocked_until)}</span>` : '<span class="badge gray plain">Expired</span>'}</td>
      <td class="actions"><div class="row-actions">
        <button class="btn ghost xs" onclick="unblockIp('${attr(b.ip)}')">Unblock</button>
      </div></td>
    </tr>`).join('') : `<tr><td colspan="6"><div class="table-empty">No IP addresses are blocked.</div></td></tr>`;

  const history = d.history.length ? d.history.map(h => `
    <tr>
      <td class="nowrap muted small">${fmtDateTime(h.attempted_at)}</td>
      <td>${h.outcome === 'success' ? '<span class="badge green plain">Success</span>' : '<span class="badge red plain">Failed</span>'}</td>
      <td class="mono">${esc(h.username)}</td>
      <td class="mono muted">${esc(h.ip)}</td>
    </tr>`).join('') : `<tr><td colspan="4"><div class="table-empty">No sign-in history matches.</div></td></tr>`;

  body.innerHTML = `
    <div class="grid grid-2" style="padding:20px 20px 0">
      <div class="card" style="box-shadow:none;border:1px solid var(--line)">
        <div class="card-head"><div><h3>Failed attempts (24h)</h3><p>Five failures from one IP locks it for 15 minutes</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Username</th><th>IP</th><th class="right">Fails</th><th>Last try</th><th>Status</th><th class="actions"></th></tr></thead>
          <tbody>${attempts}</tbody>
        </table></div>
      </div>

      <div class="card" style="box-shadow:none;border:1px solid var(--line)">
        <div class="card-head"><div><h3>Blocked IP addresses</h3><p>Temporary and permanent blocks</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>IP</th><th>Reason</th><th>By</th><th>Added</th><th>Status</th><th class="actions"></th></tr></thead>
          <tbody>${blocks}</tbody>
        </table></div>
      </div>
    </div>

    <div class="card" style="box-shadow:none;border:1px solid var(--line);margin:20px">
      <div class="card-head"><div><h3>Sign-in history</h3><p>${d.history_total.toLocaleString()} recorded attempt${d.history_total === 1 ? '' : 's'}</p></div></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>When</th><th>Outcome</th><th>Username</th><th>IP</th></tr></thead>
        <tbody>${history}</tbody>
      </table></div>
      <div class="card-foot" style="display:flex;align-items:center;gap:10px;justify-content:flex-end">
        <button class="btn ghost sm" onclick="changeSecurityPage(-1)" ${d.page <= 1 ? 'disabled' : ''}>Previous</button>
        <span class="muted small">Page ${d.page} of ${secPages}</span>
        <button class="btn ghost sm" onclick="changeSecurityPage(1)" ${d.page >= secPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>`;
}

function changeSecurityPage(delta) {
  secPage = Math.max(1, Math.min(secPages, secPage + delta));
  loadSecurity();
}

function openBlockIpForm(ip = '') {
  openModal(`
    <div class="modal-head">
      <div><h3>Block an IP address</h3><p>Nobody can sign in from this address while blocked</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('IP address', inputHtml('ip', ip, { required: true, placeholder: 'e.g. 192.168.1.25' }), { required: true, full: true })}
        ${field('Reason', inputHtml('reason', '', { placeholder: 'Optional note' }), { full: true })}
        ${field('Duration', selectHtml('duration', [
          { value: '60', label: '1 hour' },
          { value: '240', label: '4 hours' },
          { value: '1440', label: '1 day' },
          { value: 'permanent', label: 'Permanent' },
        ], '60'), { full: true })}
      </div>
      <div class="alert info" style="margin-top:14px">Blocking takes effect on the next request. You can unblock any address from this page.</div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn danger" id="blockIpBtn" onclick="blockIp()">Block IP</button>
    </div>`);
}

async function blockIp() {
  const values = formValues(el('modalBox'));
  if (!values.ip.trim()) { toast('Enter an IP address.', 'err'); return; }
  const permanent = values.duration === 'permanent';
  const button = el('blockIpBtn');
  btnLoading(button, true, 'Blocking...');
  try {
    await api('security-block-ip', {
      body: {
        ip: values.ip.trim(),
        reason: values.reason.trim(),
        permanent,
        minutes: permanent ? 0 : Number(values.duration || 60),
      },
    });
    toast('IP address blocked.');
    closeModal();
    loadSecurity();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function unblockIp(ip) {
  confirmAction(`Clear security state for <b class="mono">${esc(ip)}</b>? Failed attempts and blocks for this address are removed.`, async () => {
    try {
      await api('security-unblock-ip', { body: { ip } });
      toast('IP unblocked.');
      loadSecurity();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Unblock IP', yes: 'Unblock' });
}
