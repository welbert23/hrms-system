/* ============================================================
   MODULE: 20-dashboard.js
   Landing page: KPIs, attendance trend, headcount, pending leave
   ============================================================ */

const ACTION_LABEL = {
  login: 'Signed in',
  logout: 'Signed out',
  login_failed: 'Failed sign-in',
  install: 'System installed',
  'employee.create': 'Added employee',
  'employee.update': 'Updated employee',
  'employee.delete': 'Deleted employee',
  'department.create': 'Added department',
  'department.update': 'Updated department',
  'department.delete': 'Deleted department',
  'position.create': 'Added position',
  'position.update': 'Updated position',
  'position.delete': 'Deleted position',
  'attendance.save': 'Saved attendance',
  'attendance.delete': 'Deleted attendance',
  'attendance.punch_time_in': 'Timed in',
  'attendance.punch_lunch_out': 'Went on lunch break',
  'attendance.punch_lunch_in': 'Back from lunch',
  'attendance.punch_coffee_out': 'Went on coffee break',
  'attendance.punch_coffee_in': 'Back from coffee',
  'attendance.punch_time_out': 'Timed out',
  'leave.create': 'Filed leave',
  'leave.update': 'Updated leave',
  'leave.delete': 'Cancelled leave',
  'leave.decide': 'Decided leave',
  'leave_type.create': 'Added leave type',
  'leave_type.update': 'Updated leave type',
  'leave_type.delete': 'Deleted leave type',
  'payroll.run': 'Ran payroll',
  'payslip.update': 'Updated payslip',
  'payslip.status': 'Changed payslip status',
  'payslip.delete': 'Deleted payslip',
  'payroll_period.create': 'Added pay period',
  'payroll_period.update': 'Updated pay period',
  'payroll_period.delete': 'Deleted pay period',
  'user.create': 'Created account',
  'user.update': 'Updated account',
  'user.delete': 'Deleted account',
  'settings.save': 'Updated settings',
};
function actionLabel(action) { return ACTION_LABEL[action] || action; }

async function renderDashboard() {
  const data = await api('dashboard');
  const s = data.stats;
  const me = session();
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const latest = data.payroll;
  const maxTrend = Math.max(1, ...data.attendance_trend.map(t => t.present + t.late + t.absent));
  const maxDept = Math.max(1, ...data.headcount.map(h => h.total));

  el('content').innerHTML = `
    <div class="hero">
      <div>
        <h3>${greeting()}, ${esc(me.name.split(' ')[0])} 👋</h3>
        <p>${esc(today)} \u00B7 ${esc(state.settings.company_name || 'HRMS')}</p>
      </div>
      <div class="spacer"></div>
    </div>

    <div class="grid grid-4">
      <div class="card"><div class="stat">
        <div class="stat-ico blue"><svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
        <div><div class="stat-val">${s.employees}</div><div class="stat-lbl">Employees</div>
        <div class="stat-sub">${s.active} active \u00B7 ${s.departments} departments</div></div>
      </div></div>
      <div class="card"><div class="stat">
        <div class="stat-ico green"><svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg></div>
        <div><div class="stat-val">${s.present_today}</div><div class="stat-lbl">Present today</div>
        <div class="stat-sub">${s.late_today} late \u00B7 ${s.on_leave_today} on leave</div></div>
      </div></div>
      <div class="card"><div class="stat">
        <div class="stat-ico amber"><svg viewBox="0 0 24 24"><path d="M8 2v4M16 2v4M3 9h18M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/></svg></div>
        <div><div class="stat-val">${s.pending_leave}</div><div class="stat-lbl">Pending leave</div>
        <div class="stat-sub">${s.pending_leave ? 'Waiting for approval' : 'All clear'}</div></div>
      </div></div>
      <div class="card"><div class="stat">
        <div class="stat-ico orange"><svg viewBox="0 0 24 24"><path d="M8 19V5h4a4 4 0 1 1 0 8H8M6 8h12M6 12h12"/></svg></div>
        <div><div class="stat-val">${latest ? money(latest.net_total) : '\u2014'}</div><div class="stat-lbl">Latest payroll</div>
        <div class="stat-sub">${latest ? esc(latest.name) : 'No payroll period yet'}</div></div>
      </div></div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-head">
          <div><h3>Attendance \u00B7 last 7 days</h3><p>Present, late and absent counts per day</p></div>
          <div class="card-actions"><button class="btn ghost sm" onclick="go('attendance')">Open attendance</button></div>
        </div>
        <div class="card-body">
          <div class="bars">
            ${data.attendance_trend.map(t => {
              const total = t.present + t.late + t.absent;
              const h = p => total ? Math.max(2, Math.round(p / maxTrend * 100)) : 2;
              return `<div class="bar-col" title="${esc(t.date)} \u00B7 present ${t.present}, late ${t.late}, absent ${t.absent}">
                <div class="bar-stack">
                  <div class="bar absent" style="height:${h(t.absent)}%"></div>
                  <div class="bar late" style="height:${h(t.late)}%"></div>
                  <div class="bar present" style="height:${h(t.present)}%"></div>
                </div>
                <div class="bar-lbl">${esc(t.label)}</div>
              </div>`;
            }).join('')}
          </div>
          <div class="legend">
            <span><i style="background:#fb923c"></i>Present</span>
            <span><i style="background:#f59e0b"></i>Late</span>
            <span><i style="background:#fecaca"></i>Absent</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Headcount by department</h3><p>Where your people are assigned</p></div>
          <div class="card-actions"><button class="btn ghost sm" onclick="go('departments')">Manage</button></div>
        </div>
        <div class="card-body">
          ${data.headcount.length ? data.headcount.map(h => `
            <div class="rank-row">
              <div class="nm">${esc(h.name)}</div>
              <div class="progress" style="max-width:180px;flex:1"><i style="width:${Math.round(h.total / maxDept * 100)}%"></i></div>
              <div class="val">${h.total}</div>
            </div>`).join('') : emptyBlock('No departments yet.')}
        </div>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-head">
          <div><h3>Pending leave requests</h3><p>${s.pending_leave} request${s.pending_leave === 1 ? '' : 's'} awaiting a decision</p></div>
          <div class="card-actions"><button class="btn ghost sm" onclick="go('leave')">View all</button></div>
        </div>
        ${data.pending_leave.length ? `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th class="right">Days</th><th class="actions"></th></tr></thead>
          <tbody>${data.pending_leave.map(l => `
            <tr>
              <td><div class="person">${avatarHtml(l.employee, 'sm')}<div><div class="pname">${esc(l.employee)}</div><div class="pmeta">${esc(l.emp_code)}</div></div></div></td>
              <td>${esc(l.leave_type)}</td>
              <td class="nowrap">${fmtDateShort(l.start_date)} – ${fmtDateShort(l.end_date)}</td>
              <td class="right mono">${Number(l.days)}</td>
              <td class="right">${hasPermission('leave.approve')
                ? `<div class="row-actions">
                     <button class="btn sm" onclick="decideLeave('${l.id}','Approved')">Approve</button>
                     <button class="btn ghost sm" onclick="decideLeave('${l.id}','Rejected')">Reject</button>
                   </div>`
                : statusBadge(l.status)}</td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyBlock('No pending leave requests.')}
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Recent activity</h3><p>Latest actions recorded by the system</p></div>
          ${hasPermission('audit.view') ? '<div class="card-actions"><button class="btn ghost sm" onclick="go(\'audit\')">Full log</button></div>' : ''}
        </div>
        <div class="card-body">
          ${data.recent_activity.length ? `<div class="timeline">${data.recent_activity.map(a => `
            <div class="tl-item">
              <div class="tl-main"><b>${esc(actionLabel(a.action))}</b>${a.detail ? ' \u2014 ' + esc(a.detail) : ''}</div>
              <div class="tl-meta">${esc(a.username)} \u00B7 ${fmtDateTime(a.created_at)}</div>
            </div>`).join('')}</div>` : emptyBlock('No activity yet.')}
        </div>
      </div>
    </div>`;
}

