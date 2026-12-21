/* ============================================================
   MODULE: 75-features.js
   Extra HR modules: holidays/shifts, payroll components/loans/13th month,
   recruitment, onboarding, performance, training, assets, notifications/events.
   ============================================================ */

const featureState = { tab: 'holidays', year: new Date().getFullYear() };

async function renderFeatures() {
  const tabs = [
    { key: 'holidays', label: 'Holidays & Shifts', perm: 'attendance.view' },
    { key: 'comp', label: 'Payroll Components', perm: 'payroll.view' },
    { key: 'loans', label: 'Loans / Advances', perm: 'payroll.view' },
    { key: 'thirteenth', label: '13th Month', perm: 'payroll.view' },
    { key: 'recruitment', label: 'Recruitment', perm: 'employees.view' },
    { key: 'onboarding', label: 'Onboarding', perm: 'employees.view' },
    { key: 'performance', label: 'Performance', perm: 'employees.view' },
    { key: 'training', label: 'Training', perm: 'employees.view' },
    { key: 'assets', label: 'Assets', perm: 'departments.view' },
    { key: 'notifications', label: 'Notifications & Events', perm: 'dashboard.view' },
  ].filter(t => hasPermission(t.perm) || isSuperadmin());
  if (!tabs.find(t => t.key === featureState.tab)) featureState.tab = tabs[0]?.key || 'holidays';

  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>HR tools</h3><p>Compliance, people operations, and extra HR modules.</p></div>
      </div>
      <div class="toolbar" style="gap:8px;flex-wrap:wrap;align-items:flex-start">
        ${tabs.map(t => `<button class="btn ${featureState.tab===t.key?'':'ghost'} sm" onclick="featureState.tab='${t.key}';renderFeatures()">${esc(t.label)}</button>`).join('')}
      </div>
      <div id="featureBody" style="padding:0 18px 18px"><div class="card-empty">Loading...</div></div>
    </div>`;
  await loadFeatureTab();
}

async function loadFeatureTab() {
  const box = el('featureBody');
  if (!box) return;
  try {
    if (featureState.tab === 'holidays') return renderHolidaysTab(box);
    if (featureState.tab === 'comp') return renderComponentsTab(box);
    if (featureState.tab === 'loans') return renderLoansTab(box);
    if (featureState.tab === 'thirteenth') return renderThirteenthTab(box);
    if (featureState.tab === 'recruitment') return renderRecruitmentTab(box);
    if (featureState.tab === 'onboarding') return renderOnboardingTab(box);
    if (featureState.tab === 'performance') return renderPerformanceTab(box);
    if (featureState.tab === 'training') return renderTrainingTab(box);
    if (featureState.tab === 'assets') return renderAssetsTab(box);
    if (featureState.tab === 'notifications') return renderNotificationsTab(box);
  } catch (err) { box.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`; }
}

/* ------------------------------------------------ holidays & shifts */
async function renderHolidaysTab(box) {
  const [h, s] = await Promise.all([api('holidays', { query: { year: featureState.year } }), api('shifts')]);
  // Auto-load PH holidays once per selected year when empty.
  if (hasPermission('departments.manage') && (!h.rows || !h.rows.length)) {
    featureState._phAuto = featureState._phAuto || {};
    const y = String(featureState.year || new Date().getFullYear());
    if (!featureState._phAuto[y]) {
      featureState._phAuto[y] = true;
      box.innerHTML = '<div class="card-empty">Loading PH holidays for ' + esc(y) + '...</div>';
      try { await loadPhHolidays({ auto: true, year: Number(y) }); return; } catch (e) { /* show manual view below */ }
    }
  }
  box.innerHTML = `
    <div class="split-grid">
      <div>
        <div class="feature-head">
          <div><b>Holiday calendar</b><div class="muted tiny">Used for attendance reference and leave planning.</div></div>
          <div class="feature-actions">
            <input class="input" type="number" style="width:100px" value="${featureState.year}" onchange="featureState.year=Number(this.value||new Date().getFullYear());renderFeatures()">
            ${hasPermission('departments.manage') ? `<button class="btn soft xs" onclick="openHolidayForm()">Add holiday</button>` : ''}
          </div>
        </div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Name</th><th>Type</th><th class="actions"></th></tr></thead><tbody>
          ${h.rows.length ? h.rows.map(r => `<tr><td class="nowrap">${fmtDate(r.holiday_date)}</td><td>${esc(r.name)}</td><td>${statusBadge(r.kind)}</td>
            <td>${hasPermission('departments.manage') ? `<button class="btn ghost xs" onclick="deleteHoliday('${r.id}')">Delete</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="4"><div class="table-empty">No holidays for this year.</div></td></tr>'}
        </tbody></table></div>
      </div>
      <div>
        <div class="feature-head">
          <div><b>Shift schedules</b><div class="muted tiny">Assign to employees for expected time-in/out reference.</div></div>
          ${hasPermission('departments.manage') ? `<button class="btn soft xs" onclick="openShiftForm()">Add shift</button>` : ''}
        </div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Time</th><th>Grace</th><th class="actions"></th></tr></thead><tbody>
          ${s.rows.length ? s.rows.map(r => `<tr><td>${esc(r.name)}</td><td class="mono">${esc(r.time_in)}-${esc(r.time_out)}</td><td>${esc(r.grace_minutes||0)} min</td>
            <td class="actions"><div class="row-actions">${hasPermission('departments.manage') ? `<button class="btn ghost xs" onclick='openShiftForm(${JSON.stringify(r)})'>Edit</button><button class="btn ghost xs" onclick="deleteShift('${r.id}')">Delete</button>` : ''}</div></td></tr>`).join('') : '<tr><td colspan="4"><div class="table-empty">No shifts yet.</div></td></tr>'}
        </tbody></table></div>
      </div>
    </div>`;
}

function openHolidayForm() {
  openModal(`<div class="modal-head"><div><h3>Add holiday</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="modal-body"><div class="form-grid">
      ${field('Date', inputHtml('holiday_date', '', { type:'date', required:true }), { required:true })}
      ${field('Type', selectHtml('kind', ['Regular Holiday','Special Non-Working','Special Working','Company Holiday'], 'Regular Holiday'))}
      ${field('Name', inputHtml('name', '', { required:true }), { required:true, full:true })}
    </div></div>
    <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="holSaveBtn" onclick="saveHoliday()">Save</button></div>`);
}
async function saveHoliday() {
  const v = formValues(el('modalBox')); if (!v.holiday_date || !v.name) return toast('Date and name are required.', 'err');
  const btn = el('holSaveBtn'); btnLoading(btn,true);
  try { await api('holiday-save',{body:v}); toast('Holiday saved.'); closeModal(); renderFeatures(); } catch(e){ toast(e.message,'err'); btnLoading(btn,false);} }
async function deleteHoliday(id){ if(!confirmAction('Delete this holiday?', async()=>{ try{await api('holiday-delete',{body:{id}}); toast('Holiday deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}}, {danger:true,yes:'Delete'})) return; }
async function loadPhHolidays(opts) {
  opts = opts || {};
  const year = Number(opts.year || featureState.year || new Date().getFullYear());
  if (!hasPermission('departments.manage')) return;
  if (!opts.auto && !confirm('Load Philippine public holidays for ' + year + '? Existing same-date holidays will be updated.')) return;
  const btn = el('loadPhHolidaysBtn');
  if (btn) btnLoading(btn, true, 'Loading...');
  try {
    const res = await fetch('https://date.nager.at/api/v3/PublicHolidays/' + year + '/PH');
    if (!res.ok) throw new Error('Could not fetch PH holiday calendar.');
    const list = await res.json();
    const rows = (Array.isArray(list) ? list : []).map(function (h) {
      const name = h.localName || h.name || 'Holiday';
      const n = String(name).toLowerCase();
      const isSpecial = /eve|special|additional|black saturday/.test(n);
      return { date: h.date, name: name, kind: isSpecial ? 'Special Non-Working' : 'Regular Holiday', recurring: false };
    }).filter(function (r) { return r.date && r.name; });
    if (!rows.length) throw new Error('No holidays returned for ' + year + '.');
    const data = await api('holiday-import', { body: { rows: rows } });
    toast('Loaded ' + (data.added || rows.length) + ' PH holidays for ' + year + '.');
    await renderFeatures();
  } catch (err) {
    toast((opts.auto ? 'Auto-load failed: ' : '') + (err.message || 'Failed to load holidays.'), 'err');
    if (btn) btnLoading(btn, false, 'Load PH holidays');
    if (opts.auto) throw err;
  }
}
function openShiftForm(row={}) {
  const r = row || {};
  openModal(`<div class="modal-head"><div><h3>${r.id?'Edit shift':'Add shift'}</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="modal-body"><div class="form-grid">
      ${field('Name', inputHtml('name', r.name||'', {required:true}), {required:true})}
      ${field('Grace minutes', inputHtml('grace_minutes', r.grace_minutes ?? 10, {type:'number',min:'0'}))}
      ${field('Time in', inputHtml('time_in', r.time_in||'08:00', {type:'time', required:true}), {required:true})}
      ${field('Time out', inputHtml('time_out', r.time_out||'17:00', {type:'time', required:true}), {required:true})}
      ${field('Lunch out', inputHtml('lunch_out', r.lunch_out||'12:00', {type:'time'}))}
      ${field('Lunch in', inputHtml('lunch_in', r.lunch_in||'13:00', {type:'time'}))}
    </div></div>
    <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="shiftSaveBtn" onclick="saveShift('${r.id||''}')">Save</button></div>`);
}
async function saveShift(id){ const v=formValues(el('modalBox')); if(id) v.id=id; const btn=el('shiftSaveBtn'); btnLoading(btn,true); try{await api('shift-save',{body:v}); toast('Shift saved.'); closeModal(); await loadLookups(true); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(btn,false);} }
async function deleteShift(id){ if(!confirmAction('Delete this shift?', async()=>{try{await api('shift-delete',{body:{id}}); toast('Shift deleted.'); await loadLookups(true); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }

/* ------------------------------------------------ payroll components */
async function renderComponentsTab(box) {
  await loadLookups();
  const data = await api('salary-components');
  box.innerHTML = `
    <div class="feature-head">
      <div><b>Salary components</b><div class="muted tiny">Reusable earnings/deductions. Assign per employee as needed.</div></div>
      ${hasPermission('payroll.manage') ? `<button class="btn soft xs" onclick="openComponentForm()">Add component</button>` : ''}
    </div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Kind</th><th class="right">Default</th><th>Active</th><th class="actions"></th></tr></thead><tbody>
      ${data.rows.length ? data.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${statusBadge(r.kind==='earning'?'Approved':'Pending')}</td><td class="right mono">${money(r.default_amount)}</td><td>${r.active?statusBadge('Active'):statusBadge('Inactive')}</td>
        <td class="actions"><div class="row-actions">${hasPermission('payroll.manage') ? `<button class="btn ghost xs" onclick='openComponentForm(${JSON.stringify(r)})'>Edit</button><button class="btn ghost xs" onclick="deleteComponent('${r.id}')">Delete</button>`:''}
        <button class="btn ghost xs" onclick="openAssignComponent('${r.id}','${attr(r.name)}','${r.kind}','${r.default_amount}')">Assign</button></div></td></tr>`).join('') : '<tr><td colspan="5"><div class="table-empty">No components yet.</div></td></tr>'}
    </tbody></table></div>`;
}
function openComponentForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} salary component</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Name', inputHtml('name', r.name||'', {required:true}), {required:true})}
    ${field('Kind', selectHtml('kind',['earning','deduction'], r.kind||'earning'))}
    ${field('Default amount', inputHtml('default_amount', r.default_amount??0, {type:'number',step:'0.01',min:'0'}))}
    ${field('Active', selectHtml('active', [{value:'1',label:'Active'},{value:'0',label:'Inactive'}], String(r.active ?? 1)))}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="compSaveBtn" onclick="saveComponent('${r.id||''}')">Save</button></div>`); }
async function saveComponent(id){ const v=formValues(el('modalBox')); v.active = v.active==='1'||v.active===true; if(id) v.id=id; const btn=el('compSaveBtn'); btnLoading(btn,true); try{await api('salary-component-save',{body:v}); toast('Component saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(btn,false);} }
async function deleteComponent(id){ if(!confirmAction('Delete this component?', async()=>{try{await api('salary-component-delete',{body:{id}}); toast('Component deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }
function openAssignComponent(componentId, name, kind, amount){ openModal(`<div class="modal-head"><div><h3>Assign component</h3><p>${esc(name)} (${esc(kind)})</p></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Employee', selectHtml('employee_id', employeeOptions('', 'Select employee...')), {required:true})}
    ${field('Amount', inputHtml('amount', amount||0, {type:'number',step:'0.01',min:'0'}))}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="assignCompBtn" onclick="saveAssignComponent('${componentId}')">Assign</button></div>`); }
async function saveAssignComponent(componentId){ const v=formValues(el('modalBox')); if(!v.employee_id) return toast('Select an employee.','err'); const btn=el('assignCompBtn'); btnLoading(btn,true); try{await api('employee-component-save',{body:{employee_id:v.employee_id, component_id:componentId, amount:v.amount}}); toast('Component assigned.'); closeModal();}catch(e){toast(e.message,'err'); btnLoading(btn,false);} }

/* ------------------------------------------------ loans / advances */
async function renderLoansTab(box) {
  await loadLookups();
  const data = await api('loans');
  box.innerHTML = `
    <div class="feature-head">
      <div><b>Loans & advances</b><div class="muted tiny">Track balances and post payments.</div></div>
      ${hasPermission('payroll.manage') ? `<button class="btn soft xs" onclick="openLoanForm()">Add loan/advance</button>` : ''}
    </div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Type</th><th class="right">Principal</th><th class="right">Remaining</th><th>Status</th><th class="actions"></th></tr></thead><tbody>
      ${data.rows.length ? data.rows.map(r => `<tr><td><div class="cell-main">${esc(r.first_name)} ${esc(r.last_name)}</div><div class="cell-sub">${esc(r.emp_code)}</div></td><td>${esc(r.kind)}</td><td class="right mono">${money(r.principal)}</td><td class="right mono">${money(r.remaining)}</td><td>${statusBadge(r.status)}</td>
        <td class="actions"><div class="row-actions">${hasPermission('payroll.manage') ? `<button class="btn ghost xs" onclick="openLoanPayment('${r.id}','${attr(r.first_name+' '+r.last_name)}')">Payment</button><button class="btn ghost xs" onclick='openLoanForm(${JSON.stringify(r)})'>Edit</button><button class="btn ghost xs" onclick="deleteLoan('${r.id}')">Delete</button>`:''}</div></td></tr>`).join('') : '<tr><td colspan="6"><div class="table-empty">No loans/advances.</div></td></tr>'}
    </tbody></table></div>`;
}
function openLoanForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} loan / advance</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Employee', selectHtml('employee_id', employeeOptions('', 'Select employee...'), r.employee_id||''), {required:true})}
    ${field('Type', selectHtml('kind',['loan','advance'], r.kind||'loan'))}
    ${field('Reference no.', inputHtml('reference_no', r.reference_no||''))}
    ${field('Start date', inputHtml('start_date', r.start_date||'', {type:'date'}))}
    ${field('Principal', inputHtml('principal', r.principal??0, {type:'number',step:'0.01',min:'0'}), {required:true})}
    ${field('Amortization per cutoff', inputHtml('amortization', r.amortization??0, {type:'number',step:'0.01',min:'0'}))}
    ${field('Remaining balance', inputHtml('remaining', r.remaining ?? r.principal ?? 0, {type:'number',step:'0.01',min:'0'}))}
    ${field('Status', selectHtml('status',['Active','Paid','On Hold'], r.status||'Active'))}
    ${field('Notes', textareaHtml('notes', r.notes||''), {full:true})}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="loanSaveBtn" onclick="saveLoan('${r.id||''}')">Save</button></div>`); }
async function saveLoan(id){ const v=formValues(el('modalBox')); if(!v.employee_id) return toast('Select employee.','err'); if(id) v.id=id; const btn=el('loanSaveBtn'); btnLoading(btn,true); try{await api('loan-save',{body:v}); toast('Loan saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(btn,false);} }
function openLoanPayment(id,name){ openModal(`<div class="modal-head"><div><h3>Post payment</h3><p>${esc(name)}</p></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body">${field('Payment amount', inputHtml('amount','',{type:'number',step:'0.01',min:'0.01'}),{required:true})}</div>
  <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="loanPayBtn" onclick="saveLoanPayment('${id}')">Post payment</button></div>`); }
async function saveLoanPayment(id){ const v=formValues(el('modalBox')); const btn=el('loanPayBtn'); btnLoading(btn,true); try{await api('loan-payment',{body:{id,amount:v.amount}}); toast('Payment posted.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(btn,false);} }
async function deleteLoan(id){ if(!confirmAction('Delete this loan record?', async()=>{try{await api('loan-delete',{body:{id}}); toast('Loan deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }
/* ------------------------------------------------ 13th month */
async function renderThirteenthTab(box) {
  const year = featureState.year || new Date().getFullYear();
  const data = await api('thirteenth-month', { query: { year } });
  const total = data.rows.reduce((s,r)=>s + Number(r.thirteenth||0), 0);
  box.innerHTML = `
    <div class="feature-head">
      <div><b>13th month summary</b><div class="muted tiny">Computed as total basic pay earned in ${year} ÷ 12 (from payslip basic pay).</div></div>
      <div class="feature-actions">
        <input class="input" type="number" style="width:100px" value="${year}" onchange="featureState.year=Number(this.value||new Date().getFullYear());renderFeatures()">
        <button class="btn ghost xs" onclick="exportThirteenth()">Export CSV</button>
      </div>
    </div>
    <div class="stat-grid" style="margin-bottom:12px"><div class="stat"><div class="label">Employees</div><div class="value">${data.rows.length}</div></div><div class="stat"><div class="label">Total 13th month</div><div class="value mono">${money(total)}</div></div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Branch</th><th class="right">Basic pay total</th><th class="right">13th month</th></tr></thead><tbody>
      ${data.rows.length ? data.rows.map(r => `<tr><td><div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.emp_code)}</div></td><td>${esc(r.branch||'-')}</td><td class="right mono">${money(r.basic_total)}</td><td class="right mono">${money(r.thirteenth)}</td></tr>`).join('') : '<tr><td colspan="4"><div class="table-empty">No payroll data for this year.</div></td></tr>'}
    </tbody></table></div>`;
}
async function exportThirteenth(){ const year=featureState.year||new Date().getFullYear(); const d=await api('thirteenth-month',{query:{year}}); exportCsv(`13th-month-${year}.csv`,['Code','Name','Branch','Basic total','13th month'], d.rows.map(r=>[r.emp_code,r.name,r.branch,r.basic_total,r.thirteenth])); }

/* ------------------------------------------------ recruitment */
async function renderRecruitmentTab(box) {
  const d = await api('recruitment');
  box.innerHTML = `
    <div class="split-grid">
      <div>
        <div class="feature-head"><div><b>Job openings</b></div>${hasPermission('employees.edit')?`<button class="btn soft xs" onclick="openJobForm()">Add job</button>`:''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Title</th><th>Status</th><th class="right">Applicants</th><th class="actions"></th></tr></thead><tbody>
          ${d.jobs.length?d.jobs.map(j=>`<tr><td><div class="cell-main">${esc(j.title)}</div><div class="cell-sub">${esc(j.department||'-')} ${j.branch? '· '+esc(j.branch):''}</div></td><td>${statusBadge(j.status)}</td><td class="right mono">${j.applicants||0}</td><td class="actions"><div class="row-actions">${hasPermission('employees.edit')?`<button class="btn ghost xs" onclick='openJobForm(${JSON.stringify(j)})'>Edit</button><button class="btn ghost xs" onclick="deleteJob('${j.id}')">Delete</button>`:''}</div></td></tr>`).join(''):'<tr><td colspan="4"><div class="table-empty">No job openings.</div></td></tr>'}
        </tbody></table></div>
      </div>
      <div>
        <div class="feature-head"><div><b>Candidates</b></div>${hasPermission('employees.edit')?`<button class="btn soft xs" onclick="openCandidateForm()">Add candidate</button>`:''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Job</th><th>Stage</th><th class="actions"></th></tr></thead><tbody>
          ${d.candidates.length?d.candidates.map(c=>`<tr><td><div class="cell-main">${esc(c.name)}</div><div class="cell-sub">${esc(c.email||c.phone||'-')}</div></td><td>${esc(c.job_title||'-')}</td><td>${statusBadge(c.stage)}</td><td class="actions"><div class="row-actions">${hasPermission('employees.edit')?`<button class="btn ghost xs" onclick='openCandidateForm(${JSON.stringify(c)})'>Edit</button><button class="btn ghost xs" onclick="quickCandidateStage('${c.id}')">Stage</button><button class="btn ghost xs" onclick="deleteCandidate('${c.id}')">Delete</button>`:''}</div></td></tr>`).join(''):'<tr><td colspan="4"><div class="table-empty">No candidates.</div></td></tr>'}
        </tbody></table></div>
      </div>
    </div>`;
}
function openJobForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} job opening</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Title', inputHtml('title', r.title||'', {required:true}), {required:true, full:true})}
    ${field('Department', selectHtml('department_id', departmentOptions('\u2014 none \u2014'), r.department_id||''))}
    ${field('Branch', selectHtml('branch_id', branchOptions('\u2014 none \u2014'), r.branch_id||''))}
    ${field('Employment type', selectHtml('employment_type', ['Full-time','Part-time','Contract','Intern'], r.employment_type||'Full-time'))}
    ${field('Status', selectHtml('status',['Open','On Hold','Closed'], r.status||'Open'))}
    ${field('Description', textareaHtml('description', r.description||''), {full:true})}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="jobSaveBtn" onclick="saveJob('${r.id||''}')">Save</button></div>`); }
async function saveJob(id){ const v=formValues(el('modalBox')); if(!v.title) return toast('Title is required.','err'); if(id) v.id=id; const b=el('jobSaveBtn'); btnLoading(b,true); try{await api('job-save',{body:v}); toast('Job saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function deleteJob(id){ if(!confirmAction('Delete this job?', async()=>{try{await api('job-delete',{body:{id}}); toast('Job deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }
function openCandidateForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} candidate</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('First name', inputHtml('first_name', r.first_name||'', {required:true}), {required:true})}
    ${field('Last name', inputHtml('last_name', r.last_name||'', {required:true}), {required:true})}
    ${field('Email', inputHtml('email', r.email||''))}
    ${field('Phone', inputHtml('phone', r.phone||''))}
    ${field('Stage', selectHtml('stage',['Applied','Screening','Interview','Offer','Hired','Rejected'], r.stage||'Applied'))}
    ${field('Source', inputHtml('source', r.source||''))}
    ${field('Notes', textareaHtml('notes', r.notes||''), {full:true})}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="candSaveBtn" onclick="saveCandidate('${r.id||''}')">Save</button></div>`); }
async function saveCandidate(id){ const v=formValues(el('modalBox')); if(!v.first_name||!v.last_name) return toast('Name is required.','err'); if(id) v.id=id; const b=el('candSaveBtn'); btnLoading(b,true); try{await api('candidate-save',{body:v}); toast('Candidate saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function quickCandidateStage(id){ const stage=prompt('New stage (Applied, Screening, Interview, Offer, Hired, Rejected):','Interview'); if(!stage) return; try{await api('candidate-stage',{body:{id,stage}}); toast('Stage updated.'); renderFeatures();}catch(e){toast(e.message,'err');} }
async function deleteCandidate(id){ if(!confirmAction('Delete this candidate?', async()=>{try{await api('candidate-delete',{body:{id}}); toast('Candidate deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }

/* ------------------------------------------------ onboarding */
async function renderOnboardingTab(box){ const d=await api('onboarding'); box.innerHTML = `
  <div class="feature-head"><div><b>Onboarding / offboarding checklist</b></div>${hasPermission('employees.edit')?`<button class="btn soft xs" onclick="openOnboardingForm()">Add task</button>`:''}</div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Task</th><th>Due</th><th>Status</th><th class="actions"></th></tr></thead><tbody>
    ${d.rows.length?d.rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.title)}</td><td>${fmtDate(r.due_date)}</td><td>${statusBadge(r.status)}</td><td>${hasPermission('employees.edit')?`<button class="btn ghost xs" onclick="toggleOnboarding('${r.id}')">${r.status==='Done'?'Undo':'Done'}</button>`:''}</td></tr>`).join(''):'<tr><td colspan="5"><div class="table-empty">No onboarding tasks.</div></td></tr>'}
  </tbody></table></div>`; }
function openOnboardingForm(){ openModal(`<div class="modal-head"><div><h3>Add onboarding task</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">${field('Employee', selectHtml('employee_id', employeeOptions('','Select employee...')), {required:true})}${field('Due date', inputHtml('due_date','',{type:'date'}))}${field('Task', inputHtml('title','',{required:true}), {required:true, full:true})}</div></div>
  <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="obSaveBtn" onclick="saveOnboarding()">Save</button></div>`); }
async function saveOnboarding(){ const v=formValues(el('modalBox')); if(!v.employee_id||!v.title) return toast('Employee and task are required.','err'); const b=el('obSaveBtn'); btnLoading(b,true); try{await api('onboarding-save',{body:v}); toast('Task saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function toggleOnboarding(id){ try{await api('onboarding-toggle',{body:{id}}); renderFeatures();}catch(e){toast(e.message,'err');} }

/* ------------------------------------------------ performance */
async function renderPerformanceTab(box){ const d=await api('performance'); box.innerHTML = `
  <div class="feature-head"><div><b>Performance reviews</b></div>${hasPermission('employees.edit')?`<button class="btn soft xs" onclick="openPerformanceForm()">Add review</button>`:''}</div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Period</th><th class="right">Score</th><th>Status</th><th class="actions"></th></tr></thead><tbody>
    ${d.rows.length?d.rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.period)}</td><td class="right mono">${esc(r.score)}</td><td>${statusBadge(r.status)}</td><td class="actions"><div class="row-actions">${hasPermission('employees.edit')?`<button class="btn ghost xs" onclick='openPerformanceForm(${JSON.stringify(r)})'>Edit</button><button class="btn ghost xs" onclick="deletePerformance('${r.id}')">Delete</button>`:''}</div></td></tr>`).join(''):'<tr><td colspan="5"><div class="table-empty">No reviews.</div></td></tr>'}
  </tbody></table></div>`; }
function openPerformanceForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} performance review</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Employee', selectHtml('employee_id', employeeOptions('','Select employee...'), r.employee_id||''), {required:true})}
    ${field('Period', inputHtml('period', r.period||'', {placeholder:'2026 H1'}), {required:true})}
    ${field('Score', inputHtml('score', r.score??0, {type:'number',step:'0.01',min:'0',max:'100'}))}
    ${field('Status', selectHtml('status',['Draft','Submitted','Acknowledged'], r.status||'Draft'))}
    ${field('Goals / KPIs', textareaHtml('goals', r.goals||''), {full:true})}
    ${field('Strengths', textareaHtml('strengths', r.strengths||''), {full:true})}
    ${field('Improvements', textareaHtml('improvements', r.improvements||''), {full:true})}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="perfSaveBtn" onclick="savePerformance('${r.id||''}')">Save</button></div>`); }
async function savePerformance(id){ const v=formValues(el('modalBox')); if(!v.employee_id||!v.period) return toast('Employee and period are required.','err'); if(id) v.id=id; const b=el('perfSaveBtn'); btnLoading(b,true); try{await api('performance-save',{body:v}); toast('Review saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function deletePerformance(id){ if(!confirmAction('Delete this review?', async()=>{try{await api('performance-delete',{body:{id}}); toast('Review deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }

/* ------------------------------------------------ training */
async function renderTrainingTab(box){ const d=await api('trainings'); box.innerHTML = `
  <div class="feature-head"><div><b>Training & development</b></div>${hasPermission('employees.edit')?`<button class="btn soft xs" onclick="openTrainingForm()">Add training</button>`:''}</div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Training</th><th>Date</th><th>Status</th><th class="actions"></th></tr></thead><tbody>
    ${d.rows.length?d.rows.map(r=>`<tr><td>${esc(r.name)}</td><td><div class="cell-main">${esc(r.title)}</div><div class="cell-sub">${esc(r.provider||'-')}</div></td><td>${fmtDate(r.start_date)}</td><td>${statusBadge(r.status)}</td><td>${hasPermission('employees.edit')?`<button class="btn ghost xs" onclick='openTrainingForm(${JSON.stringify(r)})'>Edit</button> <button class="btn ghost xs" onclick="deleteTraining('${r.id}')">Delete</button>`:''}</td></tr>`).join(''):'<tr><td colspan="5"><div class="table-empty">No trainings.</div></td></tr>'}
  </tbody></table></div>`; }
function openTrainingForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} training</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Employee', selectHtml('employee_id', employeeOptions('','Select employee...'), r.employee_id||''), {required:true})}
    ${field('Status', selectHtml('status',['Planned','Ongoing','Completed','Cancelled'], r.status||'Planned'))}
    ${field('Title', inputHtml('title', r.title||'', {required:true}), {required:true, full:true})}
    ${field('Provider', inputHtml('provider', r.provider||''))}
    ${field('Hours', inputHtml('hours', r.hours??0, {type:'number',step:'0.5',min:'0'}))}
    ${field('Start date', inputHtml('start_date', r.start_date||'', {type:'date'}))}
    ${field('End date', inputHtml('end_date', r.end_date||'', {type:'date'}))}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="trSaveBtn" onclick="saveTraining('${r.id||''}')">Save</button></div>`); }
async function saveTraining(id){ const v=formValues(el('modalBox')); if(!v.employee_id||!v.title) return toast('Employee and title are required.','err'); if(id) v.id=id; const b=el('trSaveBtn'); btnLoading(b,true); try{await api('training-save',{body:v}); toast('Training saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function deleteTraining(id){ if(!confirmAction('Delete this training record?', async()=>{try{await api('training-delete',{body:{id}}); toast('Training deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }

/* ------------------------------------------------ assets */
async function renderAssetsTab(box){ const d=await api('assets'); box.innerHTML = `
  <div class="feature-head"><div><b>Company assets</b></div>${hasPermission('departments.manage')?`<button class="btn soft xs" onclick="openAssetForm()">Add asset</button>`:''}</div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Code</th><th>Name</th><th>Assigned to</th><th>Status</th><th class="actions"></th></tr></thead><tbody>
    ${d.rows.length?d.rows.map(r=>`<tr><td class="mono">${esc(r.asset_code)}</td><td><div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.category||'-')}</div></td><td>${esc(r.assignee||'Unassigned')}</td><td>${statusBadge(r.status)}</td><td>${hasPermission('departments.manage')?`<button class="btn ghost xs" onclick='openAssetForm(${JSON.stringify(r)})'>Edit</button> <button class="btn ghost xs" onclick="deleteAsset('${r.id}')">Delete</button>`:''}</td></tr>`).join(''):'<tr><td colspan="5"><div class="table-empty">No assets.</div></td></tr>'}
  </tbody></table></div>`; }
function openAssetForm(row={}){ const r=row||{}; openModal(`<div class="modal-head"><div><h3>${r.id?'Edit':'Add'} asset</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">
    ${field('Asset code', inputHtml('asset_code', r.asset_code||'', {required:true}), {required:true})}
    ${field('Name', inputHtml('name', r.name||'', {required:true}), {required:true})}
    ${field('Category', inputHtml('category', r.category||''))}
    ${field('Status', selectHtml('status',['Available','Assigned','Repair','Retired'], r.status||'Available'))}
    ${field('Assigned to', selectHtml('assigned_to', employeeOptions('','Unassigned'), r.assigned_to||''))}
    ${field('Branch', selectHtml('branch_id', branchOptions('\u2014 none \u2014'), r.branch_id||''))}
  </div></div><div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="assetSaveBtn" onclick="saveAsset('${r.id||''}')">Save</button></div>`); }
async function saveAsset(id){ const v=formValues(el('modalBox')); if(!v.asset_code||!v.name) return toast('Code and name are required.','err'); if(id) v.id=id; const b=el('assetSaveBtn'); btnLoading(b,true); try{await api('asset-save',{body:v}); toast('Asset saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function deleteAsset(id){ if(!confirmAction('Delete this asset?', async()=>{try{await api('asset-delete',{body:{id}}); toast('Asset deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }

/* ------------------------------------------------ notifications & events */
async function renderNotificationsTab(box){
  const [n, ev] = await Promise.all([api('notifications'), api('events')]);
  box.innerHTML = `
    <div class="split-grid">
      <div>
        <div class="feature-head"><div><b>My notifications</b></div>
          <div class="feature-actions">${hasPermission('users.manage')?`<button class="btn soft xs" onclick="openSendNotification()">Send</button>`:''}<button class="btn ghost xs" onclick="markAllNotificationsRead()">Mark all read</button></div></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Title</th><th>Date</th><th class="actions"></th></tr></thead><tbody>
          ${n.rows.length?n.rows.map(r=>`<tr><td><div class="cell-main">${esc(r.title)}</div><div class="cell-sub">${esc(r.body||'')}</div></td><td class="nowrap muted">${fmtDateTime(r.created_at)}</td><td class="actions">${r.read_at?'<span class="tiny muted">Read</span>':`<button class="btn ghost xs" onclick="markNotificationRead('${r.id}')">Read</button>`}</td></tr>`).join(''):'<tr><td colspan="3"><div class="table-empty">No notifications.</div></td></tr>'}
        </tbody></table></div>
      </div>
      <div>
        <div class="feature-head"><div><b>Company events</b></div>${hasPermission('settings.manage')?`<button class="btn soft xs" onclick="openEventForm()">Add event</button>`:''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Event</th><th class="actions"></th></tr></thead><tbody>
          ${ev.rows.length?ev.rows.map(r=>`<tr><td class="nowrap">${fmtDate(r.event_date)}</td><td><div class="cell-main">${esc(r.title)}</div><div class="cell-sub">${esc(r.kind||'')}</div></td><td class="actions">${hasPermission('settings.manage')?`<button class="btn ghost xs" onclick="deleteEvent('${r.id}')">Delete</button>`:''}</td></tr>`).join(''):'<tr><td colspan="3"><div class="table-empty">No upcoming events.</div></td></tr>'}
        </tbody></table></div>
      </div>
    </div>`;
}
async function markNotificationRead(id){ try{await api('notification-read',{body:{id}}); renderFeatures();}catch(e){toast(e.message,'err');} }
async function markAllNotificationsRead(){ try{await api('notification-read',{body:{}}); renderFeatures();}catch(e){toast(e.message,'err');} }
async function openSendNotification(){ const users=(await api('users')).rows||[]; openModal(`<div class="modal-head"><div><h3>Send notification</h3><p>In-app notification (no email/SMS yet).</p></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">${field('Recipient', selectHtml('user_id', userOptions(users,'Select user...')), {required:true})}${field('Title', inputHtml('title','',{required:true}), {required:true})}${field('Message', textareaHtml('body',''), {full:true})}</div></div>
  <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="notifSendBtn" onclick="sendNotification()">Send</button></div>`); }
async function sendNotification(){ const v=formValues(el('modalBox')); if(!v.user_id||!v.title) return toast('Recipient and title required.','err'); const b=el('notifSendBtn'); btnLoading(b,true); try{await api('notification-save',{body:{user_ids:[v.user_id], title:v.title, body:v.body}}); toast('Notification sent.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
function openEventForm(){ openModal(`<div class="modal-head"><div><h3>Add event</h3></div><button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="modal-body"><div class="form-grid">${field('Title', inputHtml('title','',{required:true}), {required:true})}${field('Date', inputHtml('event_date', todayISO(), {type:'date',required:true}), {required:true})}${field('Kind', selectHtml('kind',['Company','Birthday','Training','Meeting','Other'],'Company'))}${field('Description', textareaHtml('description',''), {full:true})}</div></div>
  <div class="modal-foot"><button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn" id="evtSaveBtn" onclick="saveEvent()">Save</button></div>`); }
async function saveEvent(){ const v=formValues(el('modalBox')); if(!v.title||!v.event_date) return toast('Title and date required.','err'); const b=el('evtSaveBtn'); btnLoading(b,true); try{await api('event-save',{body:v}); toast('Event saved.'); closeModal(); renderFeatures();}catch(e){toast(e.message,'err'); btnLoading(b,false);} }
async function deleteEvent(id){ if(!confirmAction('Delete this event?', async()=>{try{await api('event-delete',{body:{id}}); toast('Event deleted.'); renderFeatures();}catch(e){toast(e.message,'err');}},{danger:true,yes:'Delete'})) return; }
