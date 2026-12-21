/* ============================================================
   MODULE: 50-attendance.js
   HR/admin manual attendance entry and daily log
   ============================================================ */

const PUNCH_STATE_LABEL = {
  out: 'Not timed in',
  in: 'On duty',
  lunch: 'Lunch break',
  back: 'Back from lunch',
  coffee: 'Coffee break',
  back2: 'Back from coffee',
  done: 'Duty done',
};
const PUNCH_STATE_CLASS = {
  out: 'gray', in: 'blue', lunch: 'amber', back: 'green',
  coffee: 'purple', back2: 'green', done: 'green',
};
const attFilters = {
  date: todayISO(), from: '', to: '',
  employee_id: '', department_id: '', branch_id: '', status: '',
};

function fmtDur(minutes) {
  if (minutes == null) return '\u2014';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
function attStateBadge(state) {
  if (!state) return '';
  return `<span class="badge ${PUNCH_STATE_CLASS[state] || 'gray'}">${esc(PUNCH_STATE_LABEL[state] || state)}</span>`;
}

async function renderAttendance() {
  await loadLookups();

  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Attendance log</h3><p>Time in, lunch break, coffee break, and time out per employee per day</p></div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="exportAttendance()">
            <svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Export CSV</button>
          ${hasPermission('attendance.manage')
            ? `<button class="btn ghost" onclick="openBulkAttendanceForm()"><svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>Add 2-week cutoff</button>
               <button class="btn" onclick="openAttendanceForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add record</button>` : ''}
        </div>
      </div>
      <div class="toolbar">
        <div>
          <label class="lbl">Date</label>
          <input type="date" class="input" id="attDate" value="${attr(attFilters.date)}" onchange="attFilterChange()" style="max-width:170px">
        </div>
        <div>
          <label class="lbl">Cutoff from</label>
          <input type="date" class="input" id="attFrom" value="${attr(attFilters.from)}" onchange="attFilterChange()" style="max-width:170px">
        </div>
        <div>
          <label class="lbl">Cutoff to</label>
          <input type="date" class="input" id="attTo" value="${attr(attFilters.to)}" onchange="attFilterChange()" style="max-width:170px">
        </div>
        <div>
          <label class="lbl">Employee</label>
          <select class="select" id="attEmployee" onchange="attFilterChange()" ${!hasPermission('attendance.manage') ? 'disabled' : ''}>
            <option value="">All employees</option>
            ${state.lookups.employees.map(e => `<option value="${attr(e.id)}" ${e.id === attFilters.employee_id ? 'selected' : ''}>${esc(e.last_name)}, ${esc(e.first_name)} (${esc(e.emp_code)})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="lbl">Department</label>
          <select class="select" id="attDept" onchange="attFilterChange()">
            <option value="">All departments</option>
            ${state.lookups.departments.map(d => `<option value="${attr(d.id)}" ${d.id === attFilters.department_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="lbl">Branch</label>
          <select class="select" id="attBranch" onchange="attFilterChange()">
            <option value="">All branches</option>
            ${state.lookups.branches.map(b => `<option value="${attr(b.id)}" ${b.id === attFilters.branch_id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="lbl">Status</label>
          <select class="select" id="attStatus" onchange="attFilterChange()">
            ${['', 'Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Holiday', 'Pending'].map(s =>
              `<option value="${attr(s)}" ${s === attFilters.status ? 'selected' : ''}>${s || 'All statuses'}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>Employee</th><th>Date</th><th>In</th><th>L out</th><th>L in</th>
            <th>C out</th><th>C in</th><th>Out</th>
            <th class="right">Lunch</th><th class="right">Coffee</th><th class="right">Net</th>
            <th>Status</th><th>Note</th><th class="actions"></th>
          </tr></thead>
          <tbody id="attRows"><tr><td colspan="14"><div class="table-empty">Loading...</div></td></tr></tbody>
        </table>
      </div>
    </div>`;

  refreshAttendance();
}

async function refreshAttendance() {
  const rows = el('attRows');
  if (!rows) return;
  try {
    const data = await api('attendance', { query: attFilters });
    if (!data.rows.length) {
      rows.innerHTML = `<tr><td colspan="14"><div class="table-empty">No attendance records for this filter.</div></td></tr>`;
      return;
    }
    rows.innerHTML = data.rows.map(a => `
      <tr>
        <td><div class="person">${avatarHtml(a.employee, 'sm')}
          <div><div class="pname">${esc(a.employee)}</div><div class="pmeta">${esc(a.emp_code)} \u00B7 ${esc(a.department || '\u2014')}</div></div></div></td>
        <td class="nowrap">${fmtDate(a.work_date)}</td>
        <td class="mono">${esc(a.time_in_hms || '\u2014')}</td>
        <td class="mono">${esc(a.lunch_out_hms || '\u2014')}</td>
        <td class="mono">${esc(a.lunch_in_hms || '\u2014')}</td>
        <td class="mono">${esc(a.coffee_out_hms || '\u2014')}</td>
        <td class="mono">${esc(a.coffee_in_hms || '\u2014')}</td>
        <td class="mono">${esc(a.time_out_hms || '\u2014')}</td>
        <td class="right mono">${fmtDur(a.lunch_minutes)}</td>
        <td class="right mono">${fmtDur(a.coffee_minutes)}</td>
        <td class="right mono">${fmtDur(a.net_minutes)}</td>
        <td>${statusBadge(a.status)} ${attStateBadge(a.state)}</td>
        <td class="muted">${esc(a.note || '\u2014')}</td>
        <td>${hasPermission('attendance.manage') ? `<div class="row-actions">
          <button class="btn soft xs" onclick="openAttendanceForm('${a.id}')">Edit</button>
          <button class="btn ghost xs" style="color:#dc2626" onclick="deleteAttendance('${a.id}')">Delete</button>
        </div>` : ''}</td>
      </tr>`).join('');
  } catch (err) {
    rows.innerHTML = `<tr><td colspan="14"><div class="table-empty">${esc(err.message)}</div></td></tr>`;
  }
}

function attFilterChange() {
  attFilters.date = el('attDate').value || todayISO();
  attFilters.from = el('attFrom') ? el('attFrom').value : '';
  attFilters.to = el('attTo') ? el('attTo').value : '';
  attFilters.employee_id = el('attEmployee').value;
  attFilters.department_id = el('attDept').value;
  attFilters.branch_id = el('attBranch').value;
  attFilters.status = el('attStatus').value;
  refreshAttendance();
}

async function openAttendanceForm(id = '') {
  await loadLookups();
  let a = {
    employee_id: '', work_date: attFilters.date || todayISO(),
    time_in_hms: '', lunch_out_hms: '', lunch_in_hms: '',
    coffee_out_hms: '', coffee_in_hms: '', time_out_hms: '',
    status: 'Present', note: '',
  };
  if (id) {
    const data = await api('attendance', { query: {
      date: attFilters.date, from: attFilters.from, to: attFilters.to,
      employee_id: attFilters.employee_id, department_id: attFilters.department_id,
      branch_id: attFilters.branch_id,
    } });
    const found = data.rows.find(r => r.id === id);
    if (found) a = found;
  }
  const empOptions = state.lookups.employees.map(e => ({ value: e.id, label: `${e.last_name}, ${e.first_name} (${e.emp_code})` }));

  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit attendance' : 'Add attendance record'}</h3><p>Encoded by HR/admin. One record per employee per day. Use <b>Add 2-week cutoff</b> to create a whole semi-monthly period at once. Times must follow the time sequence.</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Employee', selectHtml('employee_id', empOptions, a.employee_id, { placeholder: 'Select employee' }), { required: true })}
        ${field('Date', inputHtml('work_date', a.work_date, { type: 'date', required: true }), { required: true })}
        ${field('Status', selectHtml('status', ['Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Holiday', 'Pending'], a.status))}
        ${field('Time in', inputHtml('time_in', a.time_in_hms || '', { type: 'time' }))}
        ${field('Lunch out', inputHtml('lunch_out', a.lunch_out_hms || '', { type: 'time' }))}
        ${field('Lunch in', inputHtml('lunch_in', a.lunch_in_hms || '', { type: 'time' }))}
        ${field('Coffee out', inputHtml('coffee_out', a.coffee_out_hms || '', { type: 'time' }))}
        ${field('Coffee in', inputHtml('coffee_in', a.coffee_in_hms || '', { type: 'time' }))}
        ${field('Time out', inputHtml('time_out', a.time_out_hms || '', { type: 'time' }))}
        ${field('Note', inputHtml('note', a.note, { placeholder: 'Optional remark' }))}
      </div>
      ${id ? `<input type="hidden" name="id" value="${attr(id)}">` : ''}
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="attSaveBtn" onclick="saveAttendance('${id}')">${id ? 'Save changes' : 'Add record'}</button>
    </div>`);
}

async function saveAttendance(id) {
  const values = formValues(el('modalBox'));
  if (!values.employee_id || !values.work_date) { toast('Employee and date are required.', 'err'); return; }
  if (values.status !== 'Absent' && values.status !== 'Pending' && !values.time_in) {
    toast('Time in is required unless the status is Absent or Pending.', 'err'); return;
  }
  const button = el('attSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('attendance-save', { body: values });
    toast(id ? 'Attendance updated.' : 'Attendance added.');
    closeModal();
    refreshAttendance();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

/* Semi-monthly payroll has two cutoffs per month. Create every calendar day
   of one cutoff at once so an employee is encoded per cutoff, not per month. */
function setBulkCutoff() {
  const cutoffEl = el('f_cutoff');
  const fromEl = el('f_from');
  const toEl = el('f_to');
  if (!cutoffEl || !fromEl || !toEl) return;
  const base = fromEl.value || todayISO();
  const parts = base.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const pad = n => String(n).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  if (cutoffEl.value === '1') {
    fromEl.value = `${year}-${pad(month)}-01`;
    toEl.value = `${year}-${pad(month)}-15`;
  } else {
    fromEl.value = `${year}-${pad(month)}-16`;
    toEl.value = `${year}-${pad(month)}-${pad(lastDay)}`;
  }
}

async function openBulkAttendanceForm() {
  await loadLookups();
  const empOptions = state.lookups.employees
    .filter(e => e.status === 'Active')
    .map(e => ({ value: e.id, label: `${e.last_name}, ${e.first_name} (${e.emp_code})` }));
  if (!empOptions.length) { toast('No active employees to encode.', 'err'); return; }

  openModal(`
    <div class="modal-head">
      <div><h3>Add 2-week attendance cutoff</h3><p>Creates blank <b>Pending</b> rows for every calendar day of the cutoff. Existing records are never overwritten.</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Employee', selectHtml('employee_id', empOptions, '', { placeholder: 'Select employee' }), { required: true })}
        ${field('Cutoff', selectHtml('cutoff', [
          { value: '1', label: '1st cutoff (1st - 15th)' },
          { value: '2', label: '2nd cutoff (16th - end of month)' },
        ], '1', { onchange: 'setBulkCutoff()' }))}
        ${field('From', inputHtml('from', '', { type: 'date', required: true }), { required: true })}
        ${field('To', inputHtml('to', '', { type: 'date', required: true }), { required: true })}
        ${field('Note', inputHtml('note', 'Cutoff setup - pending encoding'))}
      </div>
      <p class="hint">Weekends are included as calendar days. Edit each row later to encode times, or set it to Leave/Holiday/Absent.</p>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="attBulkSaveBtn" onclick="saveBulkAttendance()">Create cutoff rows</button>
    </div>`);
  setBulkCutoff();
}

async function saveBulkAttendance() {
  const values = formValues(el('modalBox'));
  if (!values.employee_id) { toast('Select an employee.', 'err'); return; }
  if (!values.from || !values.to || values.from > values.to) {
    toast('Check the cutoff from and to dates.', 'err'); return;
  }
  const button = el('attBulkSaveBtn');
  btnLoading(button, true);
  try {
    const result = await api('attendance-bulk', { body: values });
    toast(`Created ${result.created} day${result.created === 1 ? '' : 's'}; ${result.skipped} already exist.`);
    closeModal();
    attFilters.from = values.from;
    attFilters.to = values.to;
    attFilters.employee_id = values.employee_id;
    if (el('attFrom')) el('attFrom').value = values.from;
    if (el('attTo')) el('attTo').value = values.to;
    if (el('attEmployee')) el('attEmployee').value = values.employee_id;
    await refreshAttendance();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteAttendance(id) {
  confirmAction('Delete this attendance record?', async () => {
    try {
      await api('attendance-delete', { body: { id } });
      toast('Attendance deleted.');
      refreshAttendance();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete attendance', danger: true, yes: 'Delete' });
}

async function exportAttendance() {
  try {
    const data = await api('attendance', { query: attFilters });
    const label = attFilters.from && attFilters.to ? `${attFilters.from}-to-${attFilters.to}` : attFilters.date;
    exportCsv(`attendance-${label}.csv`,
      ['Employee', 'Code', 'Department', 'Date', 'Time in', 'Lunch out', 'Lunch in',
        'Coffee out', 'Coffee in', 'Time out', 'Status', 'Time state', 'Lunch minutes',
        'Coffee minutes', 'Net minutes', 'Note'],
      data.rows.map(a => [
        a.employee, a.emp_code, a.department, a.work_date,
        a.time_in_hms, a.lunch_out_hms, a.lunch_in_hms,
        a.coffee_out_hms, a.coffee_in_hms, a.time_out_hms,
        a.status, a.state_label, a.lunch_minutes, a.coffee_minutes, a.net_minutes, a.note,
      ]));
  } catch (err) { toast(err.message, 'err'); }
}


function openImportAttendance() {
  openModal(`
    <div class="modal-head"><div><h3>Import attendance (CSV)</h3><p>Columns: emp_code, work_date, time_in, lunch_out, lunch_in, coffee_out, coffee_in, time_out, status.</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="modal-body"><div class="field"><label class="lbl">CSV file</label><input class="input" type="file" id="attImportFile" accept=".csv,text/csv"></div></div>
    <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="attImportBtn" onclick="importAttendanceCsv()">Import</button></div>`);
}
async function importAttendanceCsv() {
  const file = el('attImportFile')?.files?.[0];
  if (!file) { toast('Choose a CSV file.', 'err'); return; }
  const btn = el('attImportBtn'); btnLoading(btn, true, 'Importing...');
  try {
    const rows = parseCsv(await file.text());
    const data = await api('import-attendance', { body: { rows } });
    toast(`Import done: ${data.added} rows, ${data.skipped} skipped.`);
    closeModal(); refreshAttendance();
  } catch (err) { toast(err.message, 'err'); btnLoading(btn, false); }
}
