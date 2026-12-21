/* ============================================================
   MODULE: 30-employees.js
   Employee directory, profile, add / edit / delete
   ============================================================ */

const empFilters = { q: '', department_id: '', branch_id: '', status: '' };

function canSeeSalary() {
  return hasPermission('payroll.manage') || hasPermission('payroll.view');
}

async function renderEmployees() {
  await loadLookups();
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Employee directory</h3><p><span id="empCount">\u00B7</span> people \u00B7 click a row to view the full profile</p></div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="exportEmployees()">
            <svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Export CSV</button>
          ${hasPermission('employees.create')
            ? `<button class="btn soft sm" onclick="openImportEmployees()">Import CSV</button>` : ''}
          ${hasPermission('employees.create')
            ? `<button class="btn" onclick="openEmployeeForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add employee</button>` : ''}
        </div>
      </div>
      <div class="toolbar">
        <div class="search">
          <svg viewBox="0 0 24 24"><path d="M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>
          <input class="input" id="empSearch" placeholder="Search name, code or email..." value="${attr(empFilters.q)}">
        </div>
        <select class="select" id="empDept" onchange="empFilterChange()">
          <option value="">All departments</option>
          ${state.lookups.departments.map(d => `<option value="${attr(d.id)}" ${d.id === empFilters.department_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
        </select>
        <select class="select" id="empBranch" onchange="empFilterChange()">
          <option value="">All branches</option>
          ${state.lookups.branches.map(b => `<option value="${attr(b.id)}" ${b.id === empFilters.branch_id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
        </select>
        <select class="select" id="empStatus" onchange="empFilterChange()">
          ${['', 'Active', 'On Leave', 'Resigned', 'Terminated', 'Archived'].map(s =>
            `<option value="${attr(s)}" ${s === empFilters.status ? 'selected' : ''}>${s || 'All statuses'}</option>`).join('')}
        </select>
        <div class="grow"></div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>Employee</th><th>Branch</th><th>Department / Position</th><th>Contact</th>
            <th>Type</th><th>Hired</th>${canSeeSalary() ? '<th class="right">Basic salary</th>' : ''}<th>Status</th><th class="actions"></th>
          </tr></thead>
          <tbody id="empRows"><tr><td colspan="10"><div class="table-empty">Loading...</div></td></tr></tbody>
        </table>
      </div>
    </div>`;

  // Re-wire the selects (selectHtml generates ids as f_*; replace ids used above).
  el('empSearch').addEventListener('input', debounce(e => {
    empFilters.q = e.target.value.trim();
    refreshEmployees();
  }, 300));

  refreshEmployees();
}

async function refreshEmployees() {
  const rows = el('empRows');
  if (!rows) return;
  try {
    const data = await api('employees', { query: empFilters });
    el('empCount').textContent = data.rows.length;
    if (!data.rows.length) {
      rows.innerHTML = `<tr><td colspan="10"><div class="table-empty">No employees match the current filters.</div></td></tr>`;
      return;
    }
    rows.innerHTML = data.rows.map(e => `
      <tr style="cursor:pointer" onclick="viewEmployee('${e.id}')">
        <td><div class="person">${avatarHtml(e.first_name + ' ' + e.last_name)}
          <div><div class="pname">${esc(e.first_name)} ${esc(e.last_name)}</div>
          <div class="pmeta">${esc(e.emp_code)} \u00B7 ${esc(e.email || '\u2014')}</div></div></div></td>
        <td><div class="cell-main">${esc(e.branch || '\u2014')}</div></td>
        <td><div class="cell-main">${esc(e.department || '\u2014')}</div><div class="cell-sub">${esc(e.position || '\u2014')}</div></td>
        <td class="muted">${esc(e.phone || '\u2014')}</td>
        <td>${statusBadge(e.employment_type)}</td>
        <td class="nowrap muted">${fmtDate(e.hire_date)}</td>
        ${canSeeSalary() ? `<td class="right mono">${money(e.basic_salary)}</td>` : ''}
        <td>${statusBadge(e.status)}</td>
        <td onclick="event.stopPropagation()">
          <div class="row-actions">
            <button class="btn ghost xs" onclick="viewEmployee('${e.id}')">View</button>
            ${hasPermission('employees.edit') ? `<button class="btn soft xs" onclick="openEmployeeForm('${e.id}')">Edit</button>` : ''}
            ${e.archived_at
              ? (hasPermission('employees.edit') ? `<button class="btn ghost xs" onclick="restoreEmployee('${e.id}')">Restore</button>` : '')
              : (hasPermission('employees.delete') ? `<button class="btn ghost xs" onclick="archiveEmployee('${e.id}','${attr(e.first_name + ' ' + e.last_name)}')">Archive</button>` : '')}
          </div>
        </td>
      </tr>`).join('');
  } catch (err) {
    rows.innerHTML = `<tr><td colspan="10"><div class="table-empty">${esc(err.message)}</div></td></tr>`;
  }
}

function empFilterChange() {
  empFilters.department_id = el('empDept').value;
  empFilters.branch_id = el('empBranch').value;
  empFilters.status = el('empStatus').value;
  refreshEmployees();
}

async function viewEmployee(id) {
  try {
    const data = await api('employee-get', { query: { id } });
    const e = data.row;
    const name = `${e.first_name} ${e.middle_name ? e.middle_name + ' ' : ''}${e.last_name}`;
    openModal(`
      <div class="modal-head">
        <div class="person" style="gap:14px">
          ${avatarHtml(name, 'lg')}
          <div>
            <h3>${esc(name)}</h3>
            <p>${esc(e.emp_code)} \u00B7 ${esc(e.position || 'No position')}</p>
          </div>
        </div>
        <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="chip-row" style="margin-bottom:16px">${statusBadge(e.status)}${statusBadge(e.employment_type)}</div>
        <dl class="kv">
          <dt>Branch</dt><dd>${esc(e.branch || '\u2014')}</dd>
          <dt>Department</dt><dd>${esc(e.department || '\u2014')}</dd>
          <dt>Position</dt><dd>${esc(e.position || '\u2014')}</dd>
          <dt>Shift</dt><dd>${esc(e.shift || '\u2014')}</dd>
          <dt>Reports to</dt><dd>${esc(e.manager || '\u2014')}</dd>
          <dt>Email</dt><dd>${esc(e.email || '\u2014')}</dd>
          <dt>Phone</dt><dd>${esc(e.phone || '\u2014')}</dd>
          <dt>Gender / Civil status</dt><dd>${esc(e.gender || '\u2014')}${e.civil_status ? ' / ' + esc(e.civil_status) : ''}</dd>
          <dt>Date of birth</dt><dd>${fmtDate(e.dob)}</dd>
          <dt>Citizenship</dt><dd>${esc(e.citizenship || '\u2014')}</dd>
          <dt>Date hired</dt><dd>${fmtDate(e.hire_date)}</dd>
          ${canSeeSalary() ? `<dt>Basic salary</dt><dd class="mono">${money(e.basic_salary)}</dd>` : ''}
          <dt>TIN</dt><dd>${esc(e.tin || '\u2014')}</dd>
          <dt>SSS / PhilHealth / Pag-IBIG</dt><dd>${esc(e.sss_no || '\u2014')} / ${esc(e.philhealth_no || '\u2014')} / ${esc(e.pagibig_no || '\u2014')}</dd>
          <dt>Emergency contact</dt><dd>${esc(e.emergency_name || '\u2014')}${e.emergency_relation ? ' (' + esc(e.emergency_relation) + ')' : ''}${e.emergency_phone ? ' · ' + esc(e.emergency_phone) : ''}</dd>
          <dt>Address</dt><dd>${esc(e.address || '\u2014')}</dd>
        </dl>
        <div style="margin-top:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px">
            <div><b>201 files / documents</b><div class="muted tiny">Contracts, IDs, memos, clearances.</div></div>
            ${hasPermission('employees.edit') ? `<button class="btn soft xs" onclick="openDocumentForm('${e.id}')">Add document</button>` : ''}
          </div>
          <div id="empDocs"><div class="table-empty">Loading documents...</div></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" onclick="closeModal()">Close</button>
        ${hasPermission('employees.edit') ? `<button class="btn" onclick="openEmployeeForm('${e.id}')">Edit employee</button>` : ''}
      </div>`, { wide: true });
    loadEmployeeDocuments(id);
  } catch (err) {
    toast(err.message, 'err');
  }
}

const EMP_STATUSES = ['Active', 'On Leave', 'Resigned', 'Terminated', 'Archived'];
const EMP_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern'];
const GENDERS = ['Male', 'Female', 'Other'];
const CIVIL_STATUSES = ['Single', 'Married', 'Widowed', 'Separated'];

async function openEmployeeForm(id = '') {
  await loadLookups();
  let e = { status: 'Active', employment_type: 'Full-time', hire_date: todayISO(), employee_id: id };
  if (id) {
    try { e = (await api('employee-get', { query: { id } })).row; }
    catch (err) { toast(err.message, 'err'); return; }
  }
  const positions = state.lookups.positions
    .filter(p => !e.department_id || p.department_id === e.department_id)
    .map(p => ({ value: p.id, label: p.title }));
  const canAddOrg = hasPermission('departments.manage');

  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit employee' : 'Add employee'}</h3><p>${id ? 'Update the employee record' : 'Create a new employee record'}</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <form id="empForm" onsubmit="event.preventDefault();saveEmployee('${id}')">
        <fieldset><legend>Personal information</legend>
          <div class="form-grid">
            ${field('First name', inputHtml('first_name', e.first_name, { required: true }), { required: true })}
            ${field('Middle name', inputHtml('middle_name', e.middle_name))}
            ${field('Last name', inputHtml('last_name', e.last_name, { required: true }), { required: true })}
            ${field('Employee code', inputHtml('emp_code', e.emp_code, { placeholder: 'Auto (EMP-0006)' }), { hint: 'Leave blank to generate automatically.' })}
            ${field('Email', inputHtml('email', e.email, { type: 'email' }))}
            ${field('Phone', inputHtml('phone', e.phone))}
            ${field('Gender', selectHtml('gender', ['', ...GENDERS], e.gender))}
            ${field('Civil status', selectHtml('civil_status', ['', ...CIVIL_STATUSES], e.civil_status))}
            ${field('Date of birth', inputHtml('dob', e.dob || '', { type: 'date' }))}
            ${field('Citizenship', inputHtml('citizenship', e.citizenship || 'Filipino'))}
            ${field('Address', textareaHtml('address', e.address), { full: true })}
          </div>
        </fieldset>

        <fieldset style="margin-top:16px"><legend>Employment</legend>
          <div class="form-grid">
            ${field('Department', selectHtml('department_id', departmentOptions(), e.department_id, {
              placeholder: '\u2014 none \u2014', after: 'empDeptChanged',
              add: canAddOrg ? { kind: 'department', label: '+ Add department...' } : null,
            }))}
            ${field('Branch', selectHtml('branch_id', branchOptions(), e.branch_id, {
              placeholder: '\u2014 none \u2014',
              add: canAddOrg ? { kind: 'branch', label: '+ Add branch...' } : null,
            }))}
            ${field('Position', selectHtml('position_id', positions, e.position_id, {
              placeholder: '\u2014 none \u2014',
              add: canAddOrg ? { kind: 'position', label: '+ Add position...' } : null,
            }))}
            ${field('Shift / schedule', selectHtml('shift_id', shiftOptions('\u2014 none \u2014'), e.shift_id))}
            ${field('Reports to', selectHtml('manager_id', employeeOptions(id, '\u2014 none \u2014'), e.manager_id))}
            ${field('Date hired', inputHtml('hire_date', e.hire_date, { type: 'date' }))}
            ${field('Employment type', selectHtml('employment_type', EMP_TYPES, e.employment_type))}
            ${field('Status', selectHtml('status', EMP_STATUSES, e.status))}
            ${field('Basic salary (monthly)', inputHtml('basic_salary', e.basic_salary ?? '', { type: 'number', step: '0.01', min: '0' }))}
          </div>
        </fieldset>

        <fieldset style="margin-top:16px"><legend>Government IDs & emergency contact</legend>
          <div class="form-grid">
            ${field('TIN', inputHtml('tin', e.tin))}
            ${field('SSS no.', inputHtml('sss_no', e.sss_no))}
            ${field('PhilHealth no.', inputHtml('philhealth_no', e.philhealth_no))}
            ${field('Pag-IBIG no.', inputHtml('pagibig_no', e.pagibig_no))}
            ${field('Emergency contact name', inputHtml('emergency_name', e.emergency_name))}
            ${field('Relationship', inputHtml('emergency_relation', e.emergency_relation))}
            ${field('Emergency phone', inputHtml('emergency_phone', e.emergency_phone))}
          </div>
        </fieldset>
      </form>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="empSaveBtn" onclick="saveEmployee('${id}')">${id ? 'Save changes' : 'Add employee'}</button>
    </div>`, { wide: true });
}

function empDeptChanged() {
  const dept = el('f_department_id')?.value || '';
  const select = el('f_position_id');
  if (!select) return;
  const current = select.value === '__new__' ? (select.dataset.prev || '') : select.value;
  select.innerHTML = inlineOptionsFor('position', current, dept);
  select.dataset.prev = current;
  const addBox = el('f_position_id_add');
  if (addBox) addBox.style.display = 'none';
}

async function saveEmployee(id) {
  const values = formValues(el('modalBox'));
  if (!values.first_name.trim() || !values.last_name.trim()) { toast('First and last name are required.', 'err'); return; }
  const button = el('empSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('employee-save', { body: values });
    toast(id ? 'Employee updated.' : 'Employee added.');
    closeModal();
    await loadLookups(true);
    if (currentPage === 'employees') refreshEmployees();
  } catch (err) {
    toast(err.message, 'err');
    btnLoading(button, false);
  }
}

function deleteEmployee(id, name) {
  confirmAction(`Delete <b>${esc(name)}</b>? Their attendance, leave and payslips will also be removed.`, async () => {
    try {
      await api('employee-delete', { body: { id } });
      toast('Employee deleted.');
      await loadLookups(true);
      refreshEmployees();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete employee', danger: true, yes: 'Delete' });
}

async function exportEmployees() {
  try {
    const data = await api('employees', { query: empFilters });
    const headers = ['Code', 'First name', 'Middle name', 'Last name', 'Email', 'Phone', 'Branch', 'Department', 'Position', 'Type', 'Hired', 'Status', 'Basic salary'];
    const rows = data.rows.map(e => [e.emp_code, e.first_name, e.middle_name, e.last_name, e.email, e.phone,
      e.branch, e.department, e.position, e.employment_type, e.hire_date, e.status, e.basic_salary]);
    exportCsv('employees.csv', headers, rows);
  } catch (err) { toast(err.message, 'err'); }
}

async function archiveEmployee(id, name) {
  confirmAction(`Archive <b>${esc(name)}</b>? They will be hidden from active lists but records remain.`, async () => {
    try {
      await api('employee-archive', { body: { id } });
      toast('Employee archived.');
      await loadLookups(true);
      refreshEmployees();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Archive employee', yes: 'Archive' });
}

async function restoreEmployee(id) {
  try {
    await api('employee-restore', { body: { id } });
    toast('Employee restored.');
    await loadLookups(true);
    refreshEmployees();
  } catch (err) { toast(err.message, 'err'); }
}

function openImportEmployees() {
  openModal(`
    <div class="modal-head">
      <div><h3>Import employees (CSV)</h3><p>Columns: emp_code, first_name, last_name, email, phone, hire_date, basic_salary. Existing codes/emails are skipped.</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="field"><label class="lbl">CSV file</label><input class="input" type="file" id="empImportFile" accept=".csv,text/csv"></div>
      <div class="hint">Tip: export employees first to get the header format.</div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="empImportBtn" onclick="importEmployeesCsv()">Import</button>
    </div>`);
}

async function importEmployeesCsv() {
  const file = el('empImportFile')?.files?.[0];
  if (!file) { toast('Choose a CSV file.', 'err'); return; }
  const btn = el('empImportBtn'); btnLoading(btn, true, 'Importing...');
  try {
    const rows = parseCsv(await file.text());
    const data = await api('import-employees', { body: { rows } });
    toast(`Import done: ${data.added} added, ${data.skipped} skipped.`);
    closeModal();
    await loadLookups(true);
    refreshEmployees();
  } catch (err) { toast(err.message, 'err'); btnLoading(btn, false); }
}

async function loadEmployeeDocuments(employeeId) {
  const box = el('empDocs');
  if (!box) return;
  try {
    const data = await api('documents', { query: { employee_id: employeeId } });
    if (!data.rows.length) { box.innerHTML = '<div class="muted tiny">No documents uploaded.</div>'; return; }
    box.innerHTML = `<table class="table"><thead><tr><th>Type</th><th>Title</th><th class="right">No.</th><th>Expiry</th><th class="actions"></th></tr></thead><tbody>
      ${data.rows.map(d => `<tr>
        <td>${esc(d.doc_type || '-')}</td>
        <td>${esc(d.title)}${d.file_name ? `<div class="cell-sub">${esc(d.file_name)}</div>` : ''}</td>
        <td class="right mono">${esc(d.doc_number || '-')}</td>
        <td>${fmtDate(d.expiry_date)}</td>
        <td class="actions"><div class="row-actions">
          ${d.has_file ? `<button class="btn ghost xs" onclick="downloadDocument('${d.id}')">Download</button>` : ''}
          ${hasPermission('employees.edit') ? `<button class="btn ghost xs" style="color:#dc2626" onclick="deleteDocument('${d.id}','${employeeId}')">Delete</button>` : ''}
        </div></td>
      </tr>`).join('')}
    </tbody></table>`;
  } catch (err) { box.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`; }
}

function openDocumentForm(employeeId) {
  openModal(`
    <div class="modal-head"><div><h3>Add 201 file / document</h3><p>Store contract, ID, memo, or clearance metadata. File upload is optional (max 4 MB).</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="modal-body"><div class="form-grid">
      ${field('Type', selectHtml('doc_type', ['Contract','Government ID','TIN','SSS','PhilHealth','Pag-IBIG','NBI Clearance','Medical','Memo','Other'], 'Contract'))}
      ${field('Document number', inputHtml('doc_number'))}
      ${field('Title', inputHtml('title', '', { required: true }), { required: true, full: true })}
      ${field('Issue date', inputHtml('issue_date', '', { type: 'date' }))}
      ${field('Expiry date', inputHtml('expiry_date', '', { type: 'date' }))}
      ${field('File', '<input class="input" type="file" id="docFile">', { full: true })}
      ${field('Notes', textareaHtml('notes'), { full: true })}
    </div></div>
    <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="docSaveBtn" onclick="saveDocument('${employeeId}')">Save document</button></div>`);
}

async function saveDocument(employeeId) {
  const v = formValues(el('modalBox'));
  if (!v.title?.trim()) { toast('Title is required.', 'err'); return; }
  const btn = el('docSaveBtn'); btnLoading(btn, true);
  try {
    const file = el('docFile')?.files?.[0];
    const body = { employee_id: employeeId, ...v };
    if (file) {
      if (file.size > 4 * 1024 * 1024) throw new Error('File is too large (max 4 MB).');
      const b64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(new Error('Cannot read file.'));
        r.readAsDataURL(file);
      });
      body.file_name = file.name; body.file_mime = file.type || 'application/octet-stream'; body.file_data = b64;
    }
    await api('document-save', { body });
    toast('Document saved.');
    closeModal(); viewEmployee(employeeId);
  } catch (err) { toast(err.message, 'err'); btnLoading(btn, false); }
}

async function deleteDocument(id, employeeId) {
  if (!confirmAction('Delete this document record?', async () => {
    try { await api('document-delete', { body: { id } }); toast('Document deleted.'); viewEmployee(employeeId); }
    catch (err) { toast(err.message, 'err'); }
  }, { danger: true, yes: 'Delete' })) return;
}

async function downloadDocument(id) {
  try {
    const d = await api('document-download', { query: { id } });
    const bin = atob(d.data); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: d.mime || 'application/octet-stream' }));
    a.download = d.name || 'document'; a.click(); URL.revokeObjectURL(a.href);
  } catch (err) { toast(err.message, 'err'); }
}
