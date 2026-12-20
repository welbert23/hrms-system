/* ============================================================
   MODULE: 70-users.js
   User accounts and role assignment
   ============================================================ */

let _users = [];
let _roleData = null;
let _roleCatalog = {};

async function renderUsers() {
  await loadLookups();
  const data = await api('users');
  const rows = data.rows;
  _users = rows;
  if (isSuperadmin()) {
    try {
      _roleData = await api('roles');
      _roleCatalog = _roleData.catalog || {};
    } catch (err) {
      _roleData = null;
    }
  }

  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>User accounts</h3><p>${rows.length} account${rows.length === 1 ? '' : 's'} \u00B7 roles control what each person can access</p></div>
        <div class="card-actions">
          <button class="btn" onclick="openUserForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add account</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>User</th><th>Username</th><th>Contact</th><th>Role</th><th>Linked employee</th><th>Status</th><th>Created</th><th class="actions"></th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(u => `
              <tr>
                <td><div class="person">${avatarHtml(u.name)}
                  <div><div class="pname">${esc(u.name)}${u.id === session().id ? ' <span class="badge blue plain">you</span>' : ''}</div>
                  <div class="pmeta">${esc(u.role_name || u.role)}</div></div></div></td>
                <td class="mono">${esc(u.username)}</td>
                <td>${u.email || u.phone ? `<div class="cell-main small">${esc(u.email || '\u2014')}</div><div class="cell-sub mono">${esc(u.phone || '')}</div>` : '<span class="muted">\u00B7</span>'}</td>
                <td>${roleBadge(u.role)}</td>
                <td>${u.employee ? `<div class="cell-main">${esc(u.employee)}</div><div class="cell-sub">${esc(u.emp_code)}</div>` : '<span class="muted">Not linked</span>'}</td>
                <td>${u.active ? '<span class="badge green">Active</span>' : '<span class="badge gray">Disabled</span>'}</td>
                <td class="nowrap muted">${fmtDate(u.created_at)}</td>
                <td class="actions"><div class="row-actions">
                  <button class="btn soft xs" onclick="openUserFormById('${u.id}')">Edit</button>
                  ${u.id !== session().id ? `<button class="btn ghost xs" style="color:#dc2626" onclick="deleteUser('${u.id}','${attr(u.username)}')">Delete</button>` : ''}
                </div></td>
              </tr>`).join('') : `<tr><td colspan="8"><div class="table-empty">No accounts yet.</div></td></tr>`}
          </tbody>
        </table>
      </div>
      <div class="card-foot">
        Seeded accounts include contact details. Tip: link an account to an employee so self-service attendance, leave balances and payslips work.
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>Roles &amp; permissions</h3><p>Create roles and choose exactly what each can access</p></div>
        <div class="card-actions">${isSuperadmin() ? '<button class="btn" onclick="openRoleForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add role</button>' : ''}</div>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Role</th><th>Type</th><th class="right">Permissions</th>${isSuperadmin() ? '<th class="actions"></th>' : ''}</tr></thead>
        <tbody>${rolesTableRows()}</tbody>
      </table></div>
      ${isSuperadmin() ? '<div class="card-foot">The Superadmin role is protected. Permission changes for other roles take effect on their next request.</div>' : ''}
    </div>`;
}

function rolesTableRows() {
  const roles = _roleData?.roles || state.lookups.roles.map(r => ({
    role_key: r.role_key, name: r.label || r.name, permissions: [], is_system: true,
  }));
  const canManage = isSuperadmin();
  return roles.map(r => {
    const isSuper = r.role_key === 'superadmin';
    const count = isSuper ? '<span class="badge purple plain">Full access</span>' : `${(r.permissions || []).length}`;
    let actions = '';
    if (canManage) {
      actions = isSuper
        ? '<span class="muted small">Protected</span>'
        : `<button class="btn soft xs" onclick="openRoleForm('${attr(r.role_key)}')">Edit</button>${r.is_system ? '' :
            `<button class="btn ghost xs" style="color:#dc2626" onclick="deleteRole('${attr(r.role_key)}','${attr(r.name)}')">Delete</button>`}`;
    }
    return `<tr>
      <td><div class="cell-main">${esc(r.name)}</div><div class="cell-sub mono">${esc(r.role_key)}</div></td>
      <td>${r.is_system ? '<span class="badge gray plain">Built-in</span>' : '<span class="badge purple plain">Custom</span>'}</td>
      <td class="right">${count}</td>
      ${canManage ? `<td class="actions"><div class="row-actions">${actions}</div></td>` : ''}
    </tr>`;
  }).join('');
}

async function openRoleForm(key = '') {
  if (!isSuperadmin()) { toast('Only a Superadmin can manage roles.', 'err'); return; }
  try {
    if (!_roleData) {
      _roleData = await api('roles');
      _roleCatalog = _roleData.catalog || {};
    }
  } catch (err) { toast(err.message, 'err'); return; }

  const role = (_roleData.roles || []).find(r => r.role_key === key) || null;
  if (key && !role) { toast('Role not found.', 'err'); return; }
  if (role && role.role_key === 'superadmin') { toast('The Superadmin role is protected.', 'err'); return; }

  const locked = ['users.manage'];
  const groups = Object.entries(_roleCatalog).map(([, group]) => `
    <section class="perm-group">
      <b>${esc(group.label)}</b>
      <div class="perm-grid">
        ${group.permissions.map(p => {
          const isLocked = locked.includes(p.key);
          const checked = role && (role.permissions || []).includes(p.key);
          return `<label class="check perm-check${isLocked ? ' locked' : ''}">
            <input type="checkbox" class="role-permission" value="${attr(p.key)}" ${checked ? 'checked' : ''} ${isLocked ? 'disabled' : ''}>
            <span>${esc(p.label)}</span>
          </label>`;
        }).join('')}
      </div>
    </section>`).join('');

  openModal(`
    <div class="modal-head">
      <div><h3>${role ? 'Edit role' : 'Create role'}</h3><p>${role ? esc(role.name) : 'New custom roles start with no permissions'}</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Role name', inputHtml('name', role?.name || '', { required: true }), { required: true, full: true })}
      </div>
      <div class="perm-scroll">${groups}</div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="roleSaveBtn" onclick="saveRole('${attr(key)}')">${role ? 'Save changes' : 'Create role'}</button>
    </div>`, { wide: true });
}

async function saveRole(key) {
  if (!isSuperadmin()) return;
  const name = el('f_name')?.value.trim();
  if (!name) { toast('Role name is required.', 'err'); return; }
  const permissions = $$('.role-permission:checked').map(input => input.value);
  const button = el('roleSaveBtn');
  btnLoading(button, true);
  try {
    const data = await api('roles', { body: { operation: 'save', role_key: key, name, permissions } });
    toast(key ? 'Role updated.' : `Role created \u00B7 ${data.role?.name || name}`);
    closeModal();
    await loadLookups(true);
    renderUsers();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteRole(key, name) {
  if (!isSuperadmin()) return;
  confirmAction(`Delete the <b>${esc(name)}</b> role? Users must be reassigned first.`, async () => {
    try {
      await api('roles', { body: { operation: 'delete', role_key: key } });
      toast('Role deleted.');
      await loadLookups(true);
      renderUsers();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete role', danger: true, yes: 'Delete' });
}

function roleBadge(role) {
  const cls = role === 'superadmin' ? 'purple' : role === 'hr_manager' ? 'orange' : role === 'manager' ? 'blue' : 'gray';
  return `<span class="badge ${cls}">${esc(roleLabel(role))}</span>`;
}

function userRoleBadge(role) {
  return role === 'superadmin' ? 'Superadmin' : role === 'hr_manager' ? 'HR Manager' : role === 'manager' ? 'Manager' : 'Employee';
}

function openUserFormById(id) {
  const user = _users.find(u => u.id === id);
  if (!user) { toast('Account not found.', 'err'); return; }
  openUserForm(user);
}

function openUserForm(user = null) {
  const isEdit = user && user.id;
  const u = user || { id: '', username: '', name: '', email: '', phone: '', address: '', role: 'employee', employee_id: '', active: true };
  const roleOptions = state.lookups.roles.map(r => ({ value: r.role_key, label: r.label || r.name }));
  openModal(`
    <div class="modal-head">
      <div><h3>${isEdit ? 'Edit account' : 'Add account'}</h3><p>${isEdit ? esc(u.username) : 'Create a login for a staff member'}</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Full name', inputHtml('name', u.name, { required: true }), { required: true, full: true })}
        ${field('Username', inputHtml('username', u.username, { required: true, placeholder: 'e.g. juan.dela.cruz' }), { required: true })}
        ${field('Role', selectHtml('role', roleOptions, u.role))}
        ${field('Email', inputHtml('email', u.email || '', { type: 'email', placeholder: 'name@example.com' }))}
        ${field('Phone', inputHtml('phone', u.phone || '', { placeholder: '09XX-XXX-XXXX' }))}
        ${field('Address', inputHtml('address', u.address || '', { placeholder: 'City / municipality' }), { full: true })}
        ${field('Linked employee', selectHtml('employee_id', employeeOptions('', '\u2014 not linked \u00B7'), u.employee_id), { full: true })}
        ${field(isEdit ? 'New password' : 'Password',
          inputHtml('password', '', { type: 'password', placeholder: isEdit ? 'Leave blank to keep current' : 'At least 8 characters' }),
          { hint: isEdit ? 'Only fill this in to reset the password.' : 'Minimum 8 characters.' })}
        ${field('Account status',
          `<label class="check" style="margin-top:8px"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Allow this account to sign in</label>`)}
      </div>
      ${isEdit ? `<input type="hidden" name="id" value="${attr(u.id)}">` : ''}
      <div class="alert info" style="margin-top:14px">Roles decide access. Changing a role takes effect the next time the user signs in.</div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="userSaveBtn" onclick="saveUser('${isEdit ? u.id : ''}')">${isEdit ? 'Save changes' : 'Create account'}</button>
    </div>`);
}

async function saveUser(id) {
  const values = formValues(el('modalBox'));
  if (!values.name.trim() || !values.username.trim()) { toast('Name and username are required.', 'err'); return; }
  if (!id && !values.password) { toast('A password is required for a new account.', 'err'); return; }
  const button = el('userSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('user-save', { body: values });
    toast(id ? 'Account updated.' : 'Account created.');
    closeModal();
    renderUsers();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deleteUser(id, username) {
  confirmAction(`Delete the account <b>${esc(username)}</b>? They will lose access immediately.`, async () => {
    try {
      await api('user-delete', { body: { id } });
      toast('Account deleted.');
      renderUsers();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete account', danger: true, yes: 'Delete' });
}
