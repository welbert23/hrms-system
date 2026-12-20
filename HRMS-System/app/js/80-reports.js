/* ============================================================
   MODULE: 80-reports.js
   Headcount, attendance, leave and payroll summaries
   ============================================================ */

let _report = null;
let _reportRange = null;
let _reportBranch = '';

function defaultRange() {
  const now = new Date();
  const from = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  return { from, to: todayISO() };
}

async function renderReports() {
  await loadLookups();
  const range = _reportRange || defaultRange();
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Reports</h3><p>Headcount, attendance, leave and payroll at a glance</p></div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="window.print()"><svg viewBox="0 0 24 24"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"/></svg>Print</button>
          <button class="btn ghost sm" onclick="exportReport()">Export CSV</button>
          <button class="btn" onclick="loadReports()">Run report</button>
        </div>
      </div>
      <div class="toolbar">
        <div><label class="lbl">From</label><input type="date" class="input" id="repFrom" value="${attr(range.from)}" style="max-width:170px"></div>
        <div><label class="lbl">To</label><input type="date" class="input" id="repTo" value="${attr(range.to)}" style="max-width:170px"></div>
        <div><label class="lbl">Branch</label>
          <select class="select" id="repBranch" style="max-width:200px">
            <option value="">All branches</option>
            ${state.lookups.branches.map(b => `<option value="${attr(b.id)}" ${b.id === _reportBranch ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div class="grow"></div>
        <div class="muted small">Attendance and leave figures use this date range.</div>
      </div>
    </div>
    <div id="reportBody"><div class="card"><div class="card-empty">Loading report...</div></div></div>`;
  loadReports();
}

async function loadReports() {
  const body = el('reportBody');
  const range = { from: el('repFrom').value, to: el('repTo').value };
  const branchId = el('repBranch').value;
  if (!range.from || !range.to) { toast('Choose a valid date range.', 'err'); return; }
  if (range.to < range.from) { toast('End date cannot be before start date.', 'err'); return; }
  _reportRange = range;
  _reportBranch = branchId;
  body.innerHTML = '<div class="card"><div class="card-empty">Building report...</div></div>';
  try {
    const data = await api('reports', { query: { ...range, branch_id: branchId } });
    _report = data;
    const maxDept = Math.max(1, ...data.headcount.map(h => h.total));
    const maxBranch = Math.max(1, ...data.by_branch.map(h => h.total));
    const attTotal = data.attendance.reduce((sum, a) => sum + a.total, 0) || 1;

    body.innerHTML = `
      <div class="grid grid-2">
        <div class="card">
          <div class="card-head"><div><h3>Headcount by department</h3><p>${fmtDate(data.from)} – ${fmtDate(data.to)}</p></div></div>
          <div class="card-body">
            ${data.headcount.length ? data.headcount.map(h => `
              <div class="rank-row">
                <div class="nm">${esc(h.label)}</div>
                <div class="progress" style="max-width:200px;flex:1"><i style="width:${Math.round(h.total / maxDept * 100)}%"></i></div>
                <div class="val">${h.total}</div>
              </div>`).join('') : emptyBlock('No employees.')}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><h3>Workforce mix</h3><p>Employment status and type</p></div></div>
          <div class="card-body">
            <div class="tiny muted" style="margin-bottom:8px">STATUS</div>
            <div class="chip-row" style="margin-bottom:16px">${data.statuses.map(s => `<span class="chip">${esc(s.label)}: <b>${s.total}</b></span>`).join('') || '\u2014'}</div>
            <div class="tiny muted" style="margin-bottom:8px">EMPLOYMENT TYPE</div>
            <div class="chip-row">${data.types.map(t => `<span class="chip">${esc(t.label)}: <b>${t.total}</b></span>`).join('') || '\u2014'}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Headcount by branch</h3><p>Employees grouped by assigned branch</p></div></div>
        <div class="card-body">
          ${data.by_branch.length ? data.by_branch.map(b => `
            <div class="rank-row">
              <div class="nm">${esc(b.label)}</div>
              <div class="progress" style="max-width:260px;flex:1"><i style="width:${Math.round(b.total / maxBranch * 100)}%"></i></div>
              <div class="val">${b.total}</div>
            </div>`).join('') : emptyBlock('No employees.')}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Attendance summary</h3><p>${attTotal.toLocaleString()} records in the selected period</p></div></div>
        <div class="card-body" style="padding-bottom:6px">
          <div class="chip-row">${data.attendance.map(a => `<span class="chip">${esc(a.status)}: <b>${a.total}</b> (${Math.round(a.total / attTotal * 100)}%)</span>`).join('') || '\u2014'}</div>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Employee</th><th>Code</th><th class="right">Present</th><th class="right">Late</th><th class="right">Absent</th><th class="right">On leave</th></tr></thead>
          <tbody>${data.attendance_by_employee.length ? data.attendance_by_employee.map(r => `
            <tr><td class="cell-main">${esc(r.employee)}</td><td class="muted">${esc(r.emp_code)}</td>
            <td class="right mono">${r.present}</td><td class="right mono">${r.late}</td>
            <td class="right mono">${r.absent}</td><td class="right mono">${r.on_leave}</td></tr>`).join('')
            : `<tr><td colspan="6"><div class="table-empty">No attendance in this period.</div></td></tr>`}</tbody>
        </table></div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-head"><div><h3>Leave by type</h3><p>All requests on record</p></div></div>
          <div class="card-body">
            ${data.leave_by_type.length ? data.leave_by_type.map(l => `
              <div class="rank-row"><div class="nm">${esc(l.label)}</div><div class="val">${l.total}</div></div>`).join('') : emptyBlock('No leave types.')}
            <div class="divider"></div>
            <div class="chip-row">${data.leave_by_status.map(s => `<span class="chip">${esc(s.label)}: <b>${s.total}</b></span>`).join('') || '\u2014'}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><h3>Payroll periods</h3><p>Last 12 periods</p></div></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Period</th><th>Status</th><th class="right">Payslips</th><th class="right">Net total</th></tr></thead>
            <tbody>${data.payroll.length ? data.payroll.map(p => `
              <tr><td><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}</div></td>
              <td>${statusBadge(p.status)}</td><td class="right mono">${p.payslips}</td>
              <td class="right mono">${money(p.net_total)}</td></tr>`).join('')
              : `<tr><td colspan="4"><div class="table-empty">No payroll periods.</div></td></tr>`}</tbody>
          </table></div>
        </div>
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="card"><div class="card-empty"><div class="alert danger">${esc(err.message)}</div></div></div>`;
  }
}

function exportReport() {
  if (!_report) { toast('Run the report first.', 'err'); return; }
  const rows = _report.attendance_by_employee.map(r => [r.employee, r.emp_code, r.present, r.late, r.absent, r.on_leave]);
  exportCsv(`attendance-report-${_report.from}-to-${_report.to}.csv`,
    ['Employee', 'Code', 'Present', 'Late', 'Absent', 'On leave'], rows);
}
