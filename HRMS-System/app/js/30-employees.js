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
          ${['', 'Active', 'On Leave', 'Resigned', 'Terminated'].map(s =>
            `<option value="${attr(s)}" ${s === empFilters.status ? 'selected' : ''}>${s || 'All statuses'}</option>`).join('')}
        </select>
        <div class="grow"></div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>Employee</th><th>Branch</th><th>Department / Position</th><th>Contact</th>
            <th>Type</th><th>Hired</th>${canSeeSalary() ? '<th class="right">Basic salary</th>' : ''}<th>Status</th><th></th>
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
            ${hasPermission('employees.delete') ? `<button class="btn ghost xs" style="color:#dc2626" onclick="deleteEmployee('${e.id}','${attr(e.first_name + ' ' + e.last_name)}')">Delete</button>` : ''}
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
          <dt>Reports to</dt><dd>${esc(e.manager || '\u2014')}</dd>
          <dt>Email</dt><dd>${esc(e.email || '\u2014')}</dd>
          <dt>Phone</dt><dd>${esc(e.phone || '\u2014')}</dd>
          <dt>Gender</dt><dd>${esc(e.gender || '\u2014')}</dd>
          <dt>Date of birth</dt><dd>${fmtDate(e.dob)}</dd>
          <dt>Date hired</dt><dd>${fmtDate(e.hire_date)}</dd>
          ${canSeeSalary() ? `<dt>Basic salary</dt><dd class="mono">${money(e.basic_salary)}</dd>` : ''}
          <dt>Address</dt><dd>${esc(e.address || '\u2014')}</dd>
        </dl>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" onclick="closeModal()">Close</button>
        ${hasPermission('employees.edit') ? `<button class="btn" onclick="openEmployeeForm('${e.id}')">Edit employee</button>` : ''}
      </div>`, { wide: true });
  } catch (err) {
    toast(err.message, 'err');
  }
}

const EMP_STATUSES = ['Active', 'On Leave', 'Resigned', 'Terminated'];
const EMP_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern'];
const GENDERS = ['Male', 'Female', 'Other'];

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
            ${field('Date of birth', inputHtml('dob', e.dob || '', { type: 'date' }))}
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
            ${field('Reports to', selectHtml('manager_id', employeeOptions(id, '\u2014 none \u2014'), e.manager_id))}
            ${field('Date hired', inputHtml('hire_date', e.hire_date, { type: 'date' }))}
            ${field('Employment type', selectHtml('employment_type', EMP_TYPES, e.employment_type))}
            ${field('Status', selectHtml('status', EMP_STATUSES, e.status))}
            ${field('Basic salary (monthly)', inputHtml('basic_salary', e.basic_salary ?? '', { type: 'number', step: '0.01', min: '0' }))}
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
