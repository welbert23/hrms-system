/* ============================================================
   MODULE: 65-payroll.js
   Pay periods, payroll run, payslips and deductions
   ============================================================ */

let payrollPeriodId = '';
let payrollBranchFilter = '';
let _payrollPeriods = [];

async function renderPayroll() {
  await loadLookups();
  const data = await api('payroll-periods');
  _payrollPeriods = data.rows;
  if (!payrollPeriodId || !data.rows.some(p => p.id === payrollPeriodId)) {
    payrollPeriodId = data.rows[0]?.id || '';
  }

  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Pay periods</h3><p>Create a cut-off, run payroll, then release payslips</p></div>
        <div class="card-actions">
          ${hasPermission('payroll.manage')
            ? `<button class="btn" onclick="openPeriodForm()"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>New pay period</button>` : ''}
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Period</th><th>Dates</th><th>Status</th><th class="right">Payslips</th><th class="right">Net total</th><th class="actions"></th></tr></thead>
          <tbody id="payPeriodRows"></tbody>
        </table>
      </div>
    </div>

    <div class="card" id="payslipCard">
      <div class="card-empty">Select a pay period.</div>
    </div>`;

  renderPayPeriodRows();
  if (payrollPeriodId) loadPayslips();
}

function renderPayPeriodRows() {
  const tbody = el('payPeriodRows');
  if (!tbody) return;
  if (!_payrollPeriods.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">No pay periods yet. Create one to get started.</div></td></tr>`;
    return;
  }
  const canManage = hasPermission('payroll.manage');
  tbody.innerHTML = _payrollPeriods.map(p => `
    <tr style="${p.id === payrollPeriodId ? 'background:#fff7ed' : ''}">
      <td><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${p.id === payrollPeriodId ? 'Currently open' : ''}</div></td>
      <td class="nowrap">${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}</td>
      <td>${statusBadge(p.status)}</td>
      <td>${p.payslips}</td>
      <td class="right mono">${money(p.net_total)}</td>
      <td class="actions"><div class="row-actions">
        <button class="btn ghost xs" onclick="selectPayPeriod('${p.id}')">Open</button>
        ${canManage ? `
          <button class="btn soft xs" onclick="runPayroll('${p.id}')">Run</button>
          <button class="btn ghost xs" onclick="openPeriodForm('${p.id}')">Edit</button>
          <button class="btn ghost xs" style="color:#dc2626" onclick="deletePayPeriod('${p.id}','${attr(p.name)}')">Delete</button>` : ''}
      </div></td>
    </tr>`).join('');
}

function selectPayPeriod(id) {
  payrollPeriodId = id;
  renderPayPeriodRows();
  if (currentPage === 'payroll') loadPayslips();
}

function payrollBranchChanged() {
  payrollBranchFilter = el('payBranch').value;
  loadPayslips();
}

async function loadPayslips() {
  const card = el('payslipCard');
  if (!card) return;
  if (!payrollPeriodId) {
    card.innerHTML = emptyBlock('Select a pay period above.');
    return;
  }
  card.innerHTML = '<div class="card-empty">Loading payslips...</div>';
  try {
    const data = await api('payslips', { query: { period_id: payrollPeriodId, branch_id: payrollBranchFilter } });
    const rows = data.rows;
    const canManage = hasPermission('payroll.manage');
    const released = data.period?.status === 'Released';
    const totals = rows.reduce((acc, r) => {
      acc.gross += r.basic_pay + r.allowances + r.overtime_pay;
      acc.ded += r.sss + r.philhealth + r.pagibig + r.tax + r.other_deductions;
      acc.net += r.net_pay;
      return acc;
    }, { gross: 0, ded: 0, net: 0 });

    card.innerHTML = `
      <div class="card-head">
        <div>
          <h3>${esc(data.period?.name || 'Payslips')}</h3>
          <p>${data.period ? fmtDate(data.period.start_date) + ' – ' + fmtDate(data.period.end_date) : ''} \u00B7 ${statusBadge(data.period?.status || 'Draft')}</p>
        </div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="exportPayslips()">Export CSV</button>
          ${canManage && data.period ? (released
            ? `<button class="btn ghost sm" onclick="setPayrollStatus('Draft')">Revert to draft</button>`
            : `<button class="btn sm" onclick="setPayrollStatus('Released')">Release payslips</button>`) : ''}
          ${canManage && data.period && data.period.status !== 'Released'
            ? `<button class="btn soft sm" onclick="runPayroll('${payrollPeriodId}')">Recalculate</button>` : ''}
        </div>
      </div>

      <div class="toolbar" style="padding:12px 20px 0">
        <div class="muted small">Filter payslips by branch</div>
        <select class="select" id="payBranch" onchange="payrollBranchChanged()">
          <option value="">All branches</option>
          ${state.lookups.branches.map(b => `<option value="${attr(b.id)}" ${b.id === payrollBranchFilter ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
        </select>
        <div class="grow"></div>
      </div>

      ${data.period ? `<div class="grid grid-4" style="padding:16px 20px 0">
        <div><div class="tiny muted">Payslips</div><div class="stat-val" style="font-size:19px">${rows.length}</div></div>
        <div><div class="tiny muted">Gross pay</div><div class="stat-val" style="font-size:19px">${money(totals.gross)}</div></div>
        <div><div class="tiny muted">Deductions</div><div class="stat-val" style="font-size:19px">${money(totals.ded)}</div></div>
        <div><div class="tiny muted">Net payout</div><div class="stat-val" style="font-size:19px;color:var(--green)">${money(totals.net)}</div></div>
      </div>` : ''}

      ${rows.length ? `<div class="table-wrap" style="margin-top:12px"><table class="table">
        <thead><tr>
          <th>Employee</th><th>Branch</th><th class="right">Basic</th><th class="right">Allow.</th><th class="right">OT</th>
          <th class="right">SSS</th><th class="right">PhilHealth</th><th class="right">Pag-IBIG</th>
          <th class="right">Tax</th><th class="right">Other</th><th class="right">Net pay</th><th>Status</th><th class="actions"></th>
        </tr></thead>
        <tbody>${rows.map(r => `
          <tr>
            <td><div class="person">${avatarHtml(r.employee, 'sm')}
              <div><div class="pname">${esc(r.employee)}</div><div class="pmeta">${esc(r.emp_code)} \u00B7 ${esc(r.department || '\u2014')}</div></div></div></td>
            <td>${esc(r.branch || '\u2014')}</td>
            <td class="right mono">${money(r.basic_pay)}</td>
            <td class="right mono">${money(r.allowances)}</td>
            <td class="right mono">${money(r.overtime_pay)}</td>
            <td class="right mono">${money(r.sss)}</td>
            <td class="right mono">${money(r.philhealth)}</td>
            <td class="right mono">${money(r.pagibig)}</td>
            <td class="right mono">${money(r.tax)}</td>
            <td class="right mono">${money(r.other_deductions)}</td>
            <td class="right mono strong" style="color:#15803d">${money(r.net_pay)}</td>
            <td>${statusBadge(r.status)}</td>
            <td class="actions"><div class="row-actions">
              <button class="btn soft xs" onclick="viewPayslip('${r.id}')">View</button>
              ${canManage && !released ? `
                <button class="btn ghost xs" onclick="openPayslipForm('${r.id}')">Edit</button>
                <button class="btn ghost xs" style="color:#dc2626" onclick="deletePayslip('${r.id}')">Del</button>` : ''}
            </div></td>
          </tr>`).join('')}</tbody>
      </table></div>` : emptyBlock('No payslips yet. Click "Run" on the period to generate them.')}
    `;
  } catch (err) {
    card.innerHTML = emptyBlock(err.message);
  }
}

async function openPeriodForm(id = '') {
  let p = { id: '', name: '', start_date: '', end_date: '', status: 'Draft' };
  if (id) p = _payrollPeriods.find(x => x.id === id) || p;
  openModal(`
    <div class="modal-head">
      <div><h3>${id ? 'Edit pay period' : 'New pay period'}</h3><p>Define the cut-off dates for this payroll</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        ${field('Period name', inputHtml('name', p.name, { required: true, placeholder: 'e.g. December 2026 - 1st cut-off' }), { required: true, full: true })}
        ${field('Start date', inputHtml('start_date', p.start_date, { type: 'date', required: true }), { required: true })}
        ${field('End date', inputHtml('end_date', p.end_date, { type: 'date', required: true }), { required: true })}
      </div>
      ${id ? `<input type="hidden" name="id" value="${attr(id)}">` : ''}
      <div class="alert info" style="margin-top:14px">Payroll is prorated by the number of days in the cut-off (\u00F7 30).
      SSS, PhilHealth, Pag-IBIG and withholding tax follow the rates in Settings.</div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn" id="periodSaveBtn" onclick="savePeriod('${id}')">${id ? 'Save changes' : 'Create period'}</button>
    </div>`);
}

async function savePeriod(id) {
  const values = formValues(el('modalBox'));
  if (!values.name.trim() || !values.start_date || !values.end_date) {
    toast('Name and dates are required.', 'err');
    return;
  }
  const button = el('periodSaveBtn');
  btnLoading(button, true);
  try {
    if (id) values.id = id;
    await api('payroll-period-save', { body: values });
    toast(id ? 'Pay period updated.' : 'Pay period created.');
    closeModal();
    renderPayroll();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function runPayroll(periodId) {
  confirmAction('Generate / recalculate payslips for this period? Existing allowances and deductions are kept.', async () => {
    try {
      await api('payroll-run', { body: { period_id: periodId } });
      toast('Payroll computed.');
      payrollPeriodId = periodId;
      renderPayroll();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Run payroll', yes: 'Run payroll' });
}

function setPayrollStatus(status) {
  confirmAction(status === 'Released'
    ? 'Release all payslips in this period? They become read-only after release.'
    : 'Revert this period to draft so payslips can be edited again?', async () => {
    try {
      await api('payslip-status', { body: { period_id: payrollPeriodId, status } });
      toast(status === 'Released' ? 'Payslips released.' : 'Reverted to draft.');
      renderPayroll();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: status === 'Released' ? 'Release payslips' : 'Revert to draft', yes: status === 'Released' ? 'Release' : 'Revert' });
}

function deletePayPeriod(id, name) {
  confirmAction(`Delete <b>${esc(name)}</b> and all of its payslips?`, async () => {
    try {
      await api('payroll-period-delete', { body: { id } });
      toast('Pay period deleted.');
      if (payrollPeriodId === id) payrollPeriodId = '';
      renderPayroll();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete pay period', danger: true, yes: 'Delete' });
}

function pesosInWords(value) {
  const totalCents = Math.max(0, Math.round((Number(value) || 0) * 100));
  const pesos = Math.floor(totalCents / 100);
  const cents = totalCents % 100;
  const ones = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
    'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const underThousand = n => {
    const parts = [];
    if (n >= 100) { parts.push(ones[Math.floor(n / 100)] + ' Hundred'); n %= 100; }
    if (n >= 20) {
      const t = Math.floor(n / 10);
      parts.push(tens[t] + (n % 10 ? '-' + ones[n % 10] : ''));
    } else if (n > 0) parts.push(ones[n]);
    return parts.join(' ');
  };

  if (!pesos && !cents) return 'Zero Pesos only';
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  const groups = [];
  let remaining = pesos;
  let scale = 0;
  while (remaining > 0 && scale < scales.length) {
    const part = remaining % 1000;
    if (part) groups.unshift((underThousand(part) + (scales[scale] ? ' ' + scales[scale] : '')).trim());
    remaining = Math.floor(remaining / 1000);
    scale++;
  }
  const words = groups.join(' ') || 'Zero';
  return cents ? `${words} Pesos and ${String(cents).padStart(2, '0')}/100` : `${words} Pesos only`;
}

async function viewPayslip(id) {
  try {
    const data = await api('payslips', { query: { period_id: payrollPeriodId } });
    const r = data.rows.find(x => x.id === id);
    if (!r) { toast('Payslip not found.', 'err'); return; }
    const period = data.period || {};
    const company = state.settings.company_name || 'Fightyard HRMS';
    const address = state.settings.company_address
      || 'Vista Mall, Santa Rosa – Tagaytay Rd, City of Santa Rosa, Laguna 4026';

    const earnings = [
      ['Basic Pay', r.basic_pay],
      ['Allowances', r.allowances],
      ['Overtime Pay', r.overtime_pay],
    ];
    const deductions = [
      ['SSS Contribution', r.sss],
      ['PhilHealth Contribution', r.philhealth],
      ['Pag-IBIG Contribution', r.pagibig],
      ['Withholding Tax', r.tax],
      ['Other Deductions', r.other_deductions],
    ];
    const gross = earnings.reduce((sum, [, value]) => sum + Number(value || 0), 0);
    const totalDeductions = deductions.reduce((sum, [, value]) => sum + Number(value || 0), 0);
    const net = Number(r.net_pay || 0);
    const generated = new Date().toLocaleDateString('en-PH', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
    const ref = 'PS-' + (String(period.end_date || '').replace(/-/g, '') || '00000000') + '-' + (r.emp_code || 'EMP');
    const payDate = period.end_date ? fmtDate(period.end_date) : '\u2014';

    const kv = (label, value) => `<div class="ps-kv"><span>${esc(label)}</span><strong>${esc(value || '\u2014')}</strong></div>`;
    const maxRows = Math.max(earnings.length, deductions.length);
    const amountRows = Array.from({ length: maxRows }, (_, i) => `
      <tr>
        <td>${esc(earnings[i]?.[0] || '')}</td>
        <td class="right mono">${earnings[i] ? money(earnings[i][1]) : ''}</td>
        <td>${esc(deductions[i]?.[0] || '')}</td>
        <td class="right mono">${deductions[i] ? money(deductions[i][1]) : ''}</td>
      </tr>`).join('');

    openModal(`
      <div class="modal-head">
        <div><h3>Payslip</h3><p>${esc(r.employee)} \u00B7 ${esc(period.name || 'Pay period')}</p></div>
        <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="modal-body">
        <div id="payslipPrintArea" class="ps-classic">
          <div class="ps-classic-head">
            <div class="ps-classic-name">${esc(company)}</div>
            <div class="ps-classic-addr">${esc(address)}</div>
            <div class="ps-classic-title">PAY SLIP</div>
          </div>

          <div class="ps-classic-meta">
            <div class="ps-classic-meta-grid">
              ${kv('Pay Period', period.name || '\u2014')}
              ${kv('Period Covered', `${fmtDate(period.start_date)} to ${fmtDate(period.end_date)}`)}
              ${kv('Pay Date', payDate)}
              ${kv('Reference No.', ref)}
            </div>
          </div>

          <div class="ps-classic-emp">
            <div class="ps-classic-emp-title">Employee Information</div>
            <div class="ps-classic-emp-grid">
              ${kv('Employee Name', r.employee)}
              ${kv('Employee No.', r.emp_code)}
              ${kv('Branch', r.branch)}
              ${kv('Position', r.position)}
              ${kv('Department', r.department)}
              ${kv('Employment Type', r.employment_type)}
              ${kv('Monthly Rate', money(r.monthly_rate))}
            </div>
          </div>

          <table class="ps-classic-table">
            <thead>
              <tr>
                <th colspan="2">EARNINGS</th>
                <th colspan="2">DEDUCTIONS</th>
              </tr>
              <tr class="ps-subhead">
                <th>Description</th><th class="right">Amount (₱)</th>
                <th>Description</th><th class="right">Amount (₱)</th>
              </tr>
            </thead>
            <tbody>
              ${amountRows}
            </tbody>
          </table>

          <div class="ps-classic-summary">
            <div class="ps-sum-row"><span>Gross Pay</span><strong class="mono">${money(gross)}</strong></div>
            <div class="ps-sum-row"><span>Total Deductions</span><strong class="mono">${money(totalDeductions)}</strong></div>
            <div class="ps-sum-row ps-sum-net"><span>NET PAY</span><strong class="mono">${money(net)}</strong></div>
          </div>

          <div class="ps-classic-words">
            <span>Amount in Words:</span>
            <em>${esc(pesosInWords(net))}</em>
          </div>

          <div class="ps-classic-sigs">
            <div class="ps-sig"><div class="ps-sig-line"></div><span>Prepared by</span><small>HR Department</small></div>
            <div class="ps-sig"><div class="ps-sig-line"></div><span>Checked by</span><small>Payroll Officer</small></div>
            <div class="ps-sig"><div class="ps-sig-line"></div><span>Received by</span><small>${esc(r.employee)}</small></div>
          </div>

          <div class="ps-classic-foot">
            This is a computer-generated payslip. If you find any discrepancy, please report to the HR Department within five (5) working days.
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" onclick="closeModal()">Close</button>
        <button class="btn" onclick="printPayslip()">
          <svg viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/></svg>Print payslip</button>
      </div>`, { wide: true });
  } catch (err) { toast(err.message, 'err'); }
}

function printPayslip() { window.print(); }

async function openPayslipForm(id) {
  try {
    const data = await api('payslips', { query: { period_id: payrollPeriodId } });
    const r = data.rows.find(x => x.id === id);
    if (!r) { toast('Payslip not found.', 'err'); return; }
    const otRate = Number((state.settings && state.settings.ot_rate_per_hour) || 0);
    const moneyInput = (name, value) => `<input class="input mono" id="f_${name}" name="${name}" type="number" step="0.01" min="0" value="${Number(value).toFixed(2)}" oninput="recalcPayslip()">`;

    openModal(`
      <div class="modal-head">
        <div><h3>Edit payslip</h3><p>${esc(r.employee)} \u00B7 ${esc(r.emp_code)}</p></div>
        <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="grid grid-2">
          <div>
            <fieldset><legend>Earnings</legend>
              <div class="form-grid" style="grid-template-columns:1fr">
                ${field('Basic pay (fixed)', moneyInput('basic_pay_display', r.basic_pay))}
                ${field('Allowances', moneyInput('allowances', r.allowances))}
                ${field('OT hours', `<input class="input mono" id="f_ot_hours" name="ot_hours" type="number" step="0.25" min="0" value="${Number(r.ot_hours || 0).toFixed(2)}" oninput="recalcOvertime()">`, { hint: otRate > 0 ? `Multiplied by OT rate of ₱${otRate.toFixed(2)}/hour.` : 'Set OT rate per hour in Settings to auto-compute.' })}
                ${field('Overtime pay', moneyInput('overtime_pay', r.overtime_pay), { hint: otRate > 0 ? 'Auto-filled when OT hours are entered; editable for manual amounts.' : '' })}
              </div>
            </fieldset>
          </div>
          <div>
            <fieldset><legend>Deductions</legend>
              <div class="form-grid" style="grid-template-columns:1fr 1fr">
                ${field('SSS', moneyInput('sss', r.sss))}
                ${field('PhilHealth', moneyInput('philhealth', r.philhealth))}
                ${field('Pag-IBIG', moneyInput('pagibig', r.pagibig))}
                ${field('Withholding tax', moneyInput('tax', r.tax))}
                ${field('Other deductions', moneyInput('other_deductions', r.other_deductions))}
              </div>
            </fieldset>
          </div>
        </div>
        <div class="alert success" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center">
          <span>Estimated net pay</span><b id="psNet" class="mono" style="font-size:16px">${money(r.net_pay)}</b>
        </div>
        <input type="hidden" name="id" value="${attr(id)}">
        <input type="hidden" name="basic_pay" id="f_basic_pay" value="${r.basic_pay}">
      </div>
      <div class="modal-foot">
        <button class="btn ghost" onclick="closeModal()">Cancel</button>
        <button class="btn" id="psSaveBtn" onclick="savePayslip()">Save payslip</button>
      </div>`, { wide: true });

    el('f_basic_pay_display').readOnly = true;
    el('f_basic_pay_display').style.background = '#f8fafc';
  } catch (err) { toast(err.message, 'err'); }
}

function recalcOvertime() {
  const rate = Number((state.settings && state.settings.ot_rate_per_hour) || 0);
  const hours = Number(el('f_ot_hours')?.value || 0);
  if (rate > 0 && hours > 0 && el('f_overtime_pay')) {
    el('f_overtime_pay').value = (hours * rate).toFixed(2);
  }
  recalcPayslip();
}

function recalcPayslip() {
  const get = id => Number(el('f_' + id)?.value || 0);
  const net = get('basic_pay') + get('allowances') + get('overtime_pay')
    - get('sss') - get('philhealth') - get('pagibig') - get('tax') - get('other_deductions');
  if (el('psNet')) el('psNet').textContent = money(net);
}

async function savePayslip() {
  const values = formValues(el('modalBox'));
  delete values.basic_pay_display;
  const button = el('psSaveBtn');
  btnLoading(button, true);
  try {
    await api('payslip-save', { body: values });
    toast('Payslip saved.');
    closeModal();
    loadPayslips();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

function deletePayslip(id) {
  confirmAction('Delete this payslip?', async () => {
    try {
      await api('payslip-delete', { body: { id } });
      toast('Payslip deleted.');
      loadPayslips();
    } catch (err) { toast(err.message, 'err'); }
  }, { title: 'Delete payslip', danger: true, yes: 'Delete' });
}

async function exportPayslips() {
  try {
    const data = await api('payslips', { query: { period_id: payrollPeriodId, branch_id: payrollBranchFilter } });
    exportCsv(`payslips-${data.period?.name || 'period'}.csv`,
      ['Employee', 'Code', 'Branch', 'Department', 'Basic', 'Allowances', 'Overtime', 'SSS', 'PhilHealth', 'Pag-IBIG', 'Tax', 'Other', 'Net pay', 'Status'],
      data.rows.map(r => [r.employee, r.emp_code, r.branch, r.department, r.basic_pay, r.allowances, r.overtime_pay,
        r.sss, r.philhealth, r.pagibig, r.tax, r.other_deductions, r.net_pay, r.status]));
  } catch (err) { toast(err.message, 'err'); }
}
