/* ============================================================
   MODULE: 40-departments.js
   Branches, departments and positions (org structure)
   ============================================================ */

let deptTab = 'departments';
const canManageOrg = () => hasPermission('departments.manage');

async function renderDepartments() {
  await loadLookups();
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Organisation structure</h3><p>Branches, departments, positions and who leads each team</p></div>
        <div class="card-actions" id="orgActions"></div>
      </div>
      <div class="tabs">
        <button class="tab ${deptTab === 'branches' ? 'active' : ''}" data-tab="branches" onclick="switchDeptTab('branches')">Branches</button>
        <button class="tab ${deptTab === 'departments' ? 'active' : ''}" data-tab="departments" onclick="switchDeptTab('departments')">Departments</button>
        <button class="tab ${deptTab === 'positions' ? 'active' : ''}" data-tab="positions" onclick="switchDeptTab('positions')">Positions</button>
      </div>
      <div id="orgPane"><div class="card-empty">Loading...</div></div>
    </div>`;
  loadOrgPane();
}

function switchDeptTab(tab) {
  deptTab = tab;
  $$('.tabs .tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  loadOrgPane();
}

async function loadOrgPane() {
  const pane = el('orgPane');
  const actions = el('orgActions');
  if (!pane) return;
  try {
    if (deptTab === 'branches') {
      actions.innerHTML = canManageOrg()
        ? `<button class="btn" onclick="openBranchForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add branch</button>` : '';
      const data = await api('branches');
      if (!data.rows.length) { pane.innerHTML = emptyBlock('No branches yet. Add your first branch.'); return; }
      pane.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Branch</th><th>Code</th><th class="right">Employees</th><th>Address</th><th class="actions">Actions</th></tr></thead>
        <tbody>${data.rows.map(b => `
          <tr>
            <td><div class="cell-main">${esc(b.name)}</div></td>
            <td>${b.code ? `<span class="code-tag">${esc(b.code)}</span>` : '<span class="muted">\u00B7</span>'}</td>
            <td class="right mono"><span class="count-num">${b.employees}</span></td>
            <td class="muted" style="max-width:360px">${esc(b.address || '\u2014')}</td>
            <td class="actions">${canManageOrg() ? `<div class="row-actions">
              <button class="btn soft xs" onclick="openBranchForm('${b.id}')">Edit</button>
              <button class="btn ghost xs" style="color:#dc2626" onclick="deleteBranch('${b.id}','${attr(b.name)}')">Delete</button>
            </div>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`;
    } else if (deptTab === 'departments') {
      actions.innerHTML = canManageOrg()
        ? `<button class="btn" onclick="openDepartmentForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add department</button>` : '';
      const data = await api('departments');
      if (!data.rows.length) { pane.innerHTML = emptyBlock('No departments yet. Add your first department.'); return; }
      pane.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Department</th><th>Manager</th><th class="right">Employees</th><th class="right">Positions</th><th>Description</th><th class="actions">Actions</th></tr></thead>
        <tbody>${data.rows.map(d => `
          <tr>
            <td><div class="cell-main">${esc(d.name)}</div></td>
            <td>${d.manager ? `<span class="cell-main">${esc(d.manager)}</span>` : '<span class="muted">\u00B7</span>'}</td>
            <td class="right mono"><span class="count-num">${d.employees}</span></td>
            <td class="right mono"><span class="count-num">${d.positions}</span></td>
            <td class="muted" style="max-width:320px">${esc(d.description || '\u2014')}</td>
            <td class="actions">${canManageOrg() ? `<div class="row-actions">
              <button class="btn soft xs" onclick="openDepartmentForm('${d.id}')">Edit</button>
              <button class="btn ghost xs" style="color:#dc2626" onclick="deleteDepartment('${d.id}','${attr(d.name)}')">Delete</button>
            </div>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`;
    } else {
      actions.innerHTML = canManageOrg()
        ? `<button class="btn" onclick="openPositionForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add position</button>` : '';
      const data = await api('positions');
      if (!data.rows.length) { pane.innerHTML = emptyBlock('No positions yet. Add your first position.'); return; }
      pane.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Position</th><th>Department</th><th class="right">Employees</th><th>Description</th><th class="actions">Actions</th></tr></thead>
        <tbody>${data.rows.map(p => `
          <tr>
            <td><div class="cell-main">${esc(p.title)}</div></td>
            <td>${esc(p.department || '\u2014')}</td>
            <td class="right mono"><span class="count-num">${p.employees}</span></td>
            <td class="muted" style="max-width:360px">${esc(p.description || '\u2014')}</td>
            <td class="actions">${canManageOrg() ? `<div class="row-actions">
              <button class="btn soft xs" onclick="openPositionForm('${p.id}')">Edit</button>
              <button class="btn ghost xs" style="color:#dc2626" onclick="deletePosition('${p.id}','${attr(p.title)}')">Delete</button>
            </div>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`;
    }
  } catch (err) {
    pane.innerHTML = emptyBlock(err.message);
  }
}

async function openBranchForm(id = '') {
  let b = { id: '', name: '', code: '', address: '' };
  if (id) {
    b = (await api('branches')).rows.find(x => x.id === id) || b;
  }
  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit branch' : 'Add branch'}</h3><p>Locations used to group employees</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Branch name', inputHtml('name', b.name, { required: true }), { required: true, full: true })}
        ${field('Code', inputHtml('code', b.code, { placeholder: 'e.g. SR-PRIME' }), { hint: 'Optional short code for reports and lists.' })}
        ${field('Address', textareaHtml('address', b.address), { full: true })}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="branchSaveBtn" onclick="saveBranch('${id}')">${id ? 'Save changes' : 'Add branch'}</button>
    </div>`);
}

async function saveBranch(id) {
  const values = formValues(el('modalBox'));
  if (!values.name.trim()) { toast('Branch name is required.', 'err'); return; }
  const button = el('branchSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('branch-save', { body: values });
    toast(id ? 'Branch updated.' : 'Branch added.');
    closeModal();
    await loadLookups(true);
    loadOrgPane();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteBranch(id, name) {
  confirmAction(`Delete the <b>${esc(name)}</b> branch? Employees must be moved to another branch first.`, async () => {
    try {
      await api('branch-delete', { body: { id } });
      toast('Branch deleted.');
      await loadLookups(true);
      loadOrgPane();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete branch', danger: true, yes: 'Delete' });
}

async function openDepartmentForm(id = '') {
  await loadLookups();
  let d = { id: '', name: '', manager_id: '', description: '' };
  if (id) {
    d = (await api('departments')).rows.find(x => x.id === id) || d;
  }
  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit department' : 'Add department'}</h3><p>Teams group employees and positions</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Department name', inputHtml('name', d.name, { required: true }), { required: true, full: true })}
        ${field('Manager', selectHtml('manager_id', employeeOptions('', '\u2014 none \u2014'), d.manager_id), { full: true })}
        ${field('Description', textareaHtml('description', d.description), { full: true })}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="deptSaveBtn" onclick="saveDepartment('${id}')">${id ? 'Save changes' : 'Add department'}</button>
    </div>`);
}

async function saveDepartment(id) {
  const values = formValues(el('modalBox'));
  if (!values.name.trim()) { toast('Department name is required.', 'err'); return; }
  const button = el('deptSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('department-save', { body: values });
    toast(id ? 'Department updated.' : 'Department added.');
    closeModal();
    await loadLookups(true);
    loadOrgPane();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteDepartment(id, name) {
  confirmAction(`Delete the <b>${esc(name)}</b> department?`, async () => {
    try {
      await api('department-delete', { body: { id } });
      toast('Department deleted.');
      await loadLookups(true);
      loadOrgPane();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete department', danger: true, yes: 'Delete' });
}

async function openPositionForm(id = '') {
  await loadLookups();
  let p = { id: '', title: '', department_id: '', description: '' };
  if (id) {
    p = (await api('positions')).rows.find(x => x.id === id) || p;
  }
  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit position' : 'Add position'}</h3><p>Job titles that employees can hold</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Position title', inputHtml('title', p.title, { required: true }), { required: true, full: true })}
        ${field('Department', selectHtml('department_id', departmentOptions(), p.department_id, {
          placeholder: '\u2014 none \u2014',
          add: canManageOrg() ? { kind: 'department', label: '+ Add department...' } : null,
        }), { full: true })}
        ${field('Description', textareaHtml('description', p.description), { full: true })}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="posSaveBtn" onclick="savePosition('${id}')">${id ? 'Save changes' : 'Add position'}</button>
    </div>`);
}

async function savePosition(id) {
  const values = formValues(el('modalBox'));
  if (!values.title.trim()) { toast('Position title is required.', 'err'); return; }
  const button = el('posSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('position-save', { body: values });
    toast(id ? 'Position updated.' : 'Position added.');
    closeModal();
    await loadLookups(true);
    loadOrgPane();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deletePosition(id, title) {
  confirmAction(`Delete the <b>${esc(title)}</b> position?`, async () => {
    try {
      await api('position-delete', { body: { id } });
      toast('Position deleted.');
      await loadLookups(true);
      loadOrgPane();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete position', danger: true, yes: 'Delete' });
}
