/* ============================================================
   MODULE: 60-leave.js
   Leave requests, approvals and leave types
   ============================================================ */

let leaveTab = 'requests';
let leaveFilters = { status: '' };

async function renderLeave() {
  await loadLookups();
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Leave management</h3><p>File requests, approve them and track balances</p></div>
        <div class="card-actions" id="leaveActions"></div>
      </div>
      <div class="tabs">
        <button class="tab ${leaveTab === 'requests' ? 'active' : ''}" onclick="switchLeaveTab('requests')">Requests</button>
        <button class="tab ${leaveTab === 'types' ? 'active' : ''}" onclick="switchLeaveTab('types')">Leave Types</button>
      </div>
      <div id="leavePane"><div class="card-empty">Loading...</div></div>
    </div>`;
  loadLeavePane();
}

function switchLeaveTab(tab) {
  leaveTab = tab;
  $$('.tabs .tab').forEach((b, i) => b.classList.toggle('active', (i === 0) === (tab === 'requests')));
  loadLeavePane();
}

async function loadLeavePane() {
  const pane = el('leavePane');
  const actions = el('leaveActions');
  if (!pane) return;
  try {
    if (leaveTab === 'requests') {
      actions.innerHTML = hasPermission('leave.view')
        ? `<button class="btn" onclick="openLeaveForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>File leave</button>` : '';
      const data = await api('leave-requests', { query: leaveFilters });
      const balanceHtml = data.balance.length ? `
        <div class="grid grid-4" style="padding:16px 20px 2px">
          ${data.balance.map(b => {
            const pct = b.allocated ? Math.min(100, Math.round(b.used / b.allocated * 100)) : 0;
            return `<div style="border:1px solid var(--line);border-radius:10px;padding:12px 14px">
              <div class="tiny muted">${esc(b.name)}</div>
              <div style="display:flex;align-items:baseline;gap:6px;margin:4px 0 8px">
                <b style="font-size:19px">${b.remaining}</b><span class="tiny muted">/ ${b.allocated || '∞'} days left</span>
              </div>
              <div class="progress"><i style="width:${pct}%"></i></div>
            </div>`;
          }).join('')}
        </div>` : '';

      pane.innerHTML = `${balanceHtml}
        <div class="toolbar">
          <div class="search"><svg viewBox="0 0 24 24"><path d="M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>
            <input class="input" id="leaveSearch" placeholder="Filter this table..." oninput="filterLeaveRows()"></div>
          <select class="select" id="leaveStatus" onchange="leaveStatusChange()">
            ${['', 'Pending', 'Approved', 'Rejected'].map(s => `<option value="${attr(s)}" ${s === leaveFilters.status ? 'selected' : ''}>${s || 'All statuses'}</option>`).join('')}
          </select>
          <div class="grow"></div>
          <button class="btn ghost sm" onclick="exportLeave()">Export CSV</button>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th class="right">Days</th><th>Reason</th><th>Status</th><th class="actions"></th></tr></thead>
          <tbody id="leaveRows"></tbody>
        </table></div>`;
      renderLeaveRows(data.rows);
    } else {
      actions.innerHTML = hasPermission('leave.manage')
        ? `<button class="btn" onclick="openLeaveTypeForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add leave type</button>` : '';
      const data = await api('leave-types');
      if (!data.rows.length) { pane.innerHTML = emptyBlock('No leave types configured yet.'); return; }
      pane.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Leave type</th><th class="right">Days per year</th><th>Paid</th><th class="right">Requests</th><th class="actions"></th></tr></thead>
        <tbody>${data.rows.map(t => `
          <tr>
            <td><div class="cell-main">${esc(t.name)}</div></td>
            <td class="right mono">${t.days_per_year || 'Unlimited'}</td>
            <td>${boolBadge(t.paid)}</td>
            <td class="right mono">${t.requests}</td>
            <td>${hasPermission('leave.manage') ? `<div class="row-actions">
              <button class="btn soft xs" onclick="openLeaveTypeForm('${t.id}')">Edit</button>
              <button class="btn ghost xs" style="color:#dc2626" onclick="deleteLeaveType('${t.id}','${attr(t.name)}')">Delete</button>
            </div>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`;
    }
  } catch (err) {
    pane.innerHTML = emptyBlock(err.message);
  }
}

let _leaveRows = [];
function renderLeaveRows(rows) {
  _leaveRows = rows;
  filterLeaveRows();
}

function filterLeaveRows() {
  const tbody = el('leaveRows');
  if (!tbody) return;
  const q = (el('leaveSearch')?.value || '').toLowerCase().trim();
  const rows = _leaveRows.filter(r => !q ||
    r.employee.toLowerCase().includes(q) ||
    r.leave_type.toLowerCase().includes(q) ||
    (r.reason || '').toLowerCase().includes(q));

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty">No leave requests found.</div></td></tr>`;
    return;
  }
  const canApprove = hasPermission('leave.approve');
  tbody.innerHTML = rows.map(l => `
    <tr>
      <td><div class="person">${avatarHtml(l.employee, 'sm')}
        <div><div class="pname">${esc(l.employee)}</div><div class="pmeta">${esc(l.emp_code)}${l.department ? ' \u00B7 ' + esc(l.department) : ''}</div></div></div></td>
      <td>${esc(l.leave_type)} ${l.paid ? '' : '<span class="badge gray plain" style="margin-left:4px">Unpaid</span>'}</td>
      <td class="nowrap">${fmtDateShort(l.start_date)} – ${fmtDateShort(l.end_date)}<div class="cell-sub">${fmtDate(l.start_date)}</div></td>
      <td class="right mono">${Number(l.days)}</td>
      <td class="muted" style="max-width:260px">${esc(l.reason || '\u2014')}</td>
      <td>${statusBadge(l.status)}${l.decided_by_name ? `<div class="cell-sub">by ${esc(l.decided_by_name)}</div>` : ''}</td>
      <td class="actions"><div class="row-actions">
        ${canApprove && l.status === 'Pending' ? `
          <button class="btn xs" onclick="decideLeave('${l.id}','Approved')">Approve</button>
          <button class="btn ghost xs" onclick="decideLeave('${l.id}','Rejected')">Reject</button>` : ''}
        ${l.employee_id === myEmployeeId() || hasPermission('leave.manage')
          ? `<button class="btn ghost xs" style="color:#dc2626" onclick="deleteLeave('${l.id}')">Cancel</button>` : ''}
      </div></td>
    </tr>`).join('');
}

function leaveStatusChange() {
  leaveFilters.status = el('leaveStatus').value;
  loadLeavePane();
}

async function openLeaveForm() {
  await loadLookups();
  const manage = hasPermission('leave.manage');
  const empId = myEmployeeId() || '';
  openModal(`
    <div class="modal-head">
      <div><h3>File a leave request</h3><p>New requests start as Pending until approved</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Employee', manage
          ? selectHtml('employee_id', employeeOptions('', ''), empId, { placeholder: 'Select employee' })
          : `<input class="input" value="${attr(session().name)}" readonly>`, { required: true })}
        ${field('Leave type', selectHtml('leave_type_id', leaveTypeOptions(), '', { placeholder: 'Select leave type' }), { required: true })}
        ${field('Start date', inputHtml('start_date', todayISO(), { type: 'date', required: true }), { required: true })}
        ${field('End date', inputHtml('end_date', todayISO(), { type: 'date', required: true }), { required: true })}
        ${field('Number of days', inputHtml('days', '1', { type: 'number', step: '0.5', min: '0.5' }), { hint: 'Auto-calculated \u00B7 adjust for half days.' })}
        ${field('Reason', textareaHtml('reason', '', { placeholder: 'Short explanation...' }), { full: true })}
      </div>
      ${manage ? '' : `<input type="hidden" name="employee_id" value="${attr(empId)}">`}
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="leaveSaveBtn" onclick="saveLeave()">Submit request</button>
    </div>`);

  const start = el('f_start_date');
  const end = el('f_end_date');
  const calc = () => {
    if (start.value && end.value) {
      el('f_days').value = Math.max(0.5, daysBetween(start.value, end.value));
    }
  };
  start.addEventListener('change', calc);
  end.addEventListener('change', calc);
}

async function saveLeave() {
  const values = formValues(el('modalBox'));
  if (!values.leave_type_id || !values.start_date || !values.end_date) {
    toast('Leave type and dates are required.', 'err');
    return;
  }
  const button = el('leaveSaveBtn');
  btnLoading(button, true);
  try {
    await api('leave-save', { body: values });
    toast('Leave request submitted.');
    closeModal();
    loadLeavePane();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

async function decideLeave(id, decision) {
  try {
    await api('leave-decide', { body: { id, decision } });
    toast(`Leave ${decision.toLowerCase()}.`);
    if (currentPage === 'leave') loadLeavePane();
    else if (currentPage === 'dashboard') go('dashboard', false);
  } catch (err) { toast(err.message, 'err'); }
}

function deleteLeave(id) {
  confirmAction('Cancel this leave request?', async () => {
    try {
      await api('leave-delete', { body: { id } });
      toast('Leave request cancelled.');
      loadLeavePane();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Cancel leave', danger: true, yes: 'Cancel request' });
}

async function openLeaveTypeForm(id = '') {
  let t = { id: '', name: '', days_per_year: 15, paid: true };
  if (id) {
    const data = await api('leave-types');
    t = data.rows.find(x => x.id === id) || t;
  }
  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit leave type' : 'Add leave type'}</h3><p>Define the leave categories employees can file</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Name', inputHtml('name', t.name, { required: true }), { required: true, full: true })}
        ${field('Days allowed per year', inputHtml('days_per_year', t.days_per_year, { type: 'number', min: '0' }), { hint: '0 = unlimited / not tracked.' })}
        ${field('Paid leave', `<label class="check" style="margin-top:26px"><input type="checkbox" name="paid" ${t.paid ? 'checked' : ''}> Yes, this leave is paid</label>`)}
        ${field('Carry-over', `<label class="check" style="margin-top:26px"><input type="checkbox" name="carry_over" ${t.carry_over ? 'checked' : ''}> Allow carry-over</label>`)}
        ${field('Max carry-over days', inputHtml('max_carry_days', t.max_carry_days ?? 0, { type: 'number', min: '0', step: '0.5' }))}
        ${field('Expiry (months)', inputHtml('expiry_months', t.expiry_months ?? 0, { type: 'number', min: '0' }), { hint: '0 = no expiry.' })}
        ${field('Exclude holidays', `<label class="check" style="margin-top:26px"><input type="checkbox" name="exclude_holidays" ${t.exclude_holidays !== 0 ? 'checked' : ''}> Exclude holidays from day count</label>`)}
      </div>
      ${id ? `<input type="hidden" name="id" value="${attr(id)}">` : ''}
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="ltSaveBtn" onclick="saveLeaveType('${id}')">${id ? 'Save changes' : 'Add leave type'}</button>
    </div>`);
}

async function saveLeaveType(id) {
  const values = formValues(el('modalBox'));
  if (!values.name.trim()) { toast('Name is required.', 'err'); return; }
  const button = el('ltSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('leave-type-save', { body: values });
    toast(id ? 'Leave type updated.' : 'Leave type added.');
    closeModal();
    await loadLookups(true);
    loadLeavePane();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteLeaveType(id, name) {
  confirmAction(`Delete the <b>${esc(name)}</b> leave type?`, async () => {
    try {
      await api('leave-type-delete', { body: { id } });
      toast('Leave type deleted.');
      await loadLookups(true);
      loadLeavePane();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete leave type', danger: true, yes: 'Delete' });
}

async function exportLeave() {
  try {
    const data = await api('leave-requests', { query: leaveFilters });
    exportCsv('leave-requests.csv',
      ['Employee', 'Code', 'Department', 'Type', 'Start', 'End', 'Days', 'Reason', 'Status', 'Decided by'],
      data.rows.map(l => [l.employee, l.emp_code, l.department, l.leave_type, l.start_date, l.end_date, l.days, l.reason, l.status, l.decided_by_name || '']));
  } catch (err) { toast(err.message, 'err'); }
}

async function showLeaveBalances() {
  try {
    const year = new Date().getFullYear();
    const data = await api('leave-balances', { query: { year } });
    const rows = data.rows || [];
    openModal(`
      <div class="modal-head"><div><h3>Leave balances (${year})</h3><p>Used/pending/remaining per employee and leave type. Includes adjustments; holidays excluded when configured.</p></div>
        <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="modal-body"><div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Type</th><th class="right">Allowed</th><th class="right">Used</th><th class="right">Pending</th><th class="right">Remaining</th></tr></thead><tbody>
        ${rows.length ? rows.map(r => `<tr><td>${esc(r.employee)}</td><td>${esc(r.leave_type)}</td><td class="right mono">${Number(r.days_per_year||0)+Number(r.adjusted_days||0)}</td><td class="right mono">${Number(r.used_days||0)}</td><td class="right mono">${Number(r.pending_days||0)}</td><td class="right mono"><b>${Number(r.remaining_days||0)}</b></td></tr>`).join('') : '<tr><td colspan="6"><div class="table-empty">No balance data.</div></td></tr>'}
      </tbody></table></div></div>
      <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Close</button></div>`, { wide: true });
  } catch (err) { toast(err.message, 'err'); }
}
