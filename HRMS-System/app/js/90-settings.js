/* ============================================================
   MODULE: 90-settings.js
   Company profile, work hours and payroll rates
   ============================================================ */

async function renderSettings() {
  const s = state.settings;

  el('content').innerHTML = `
    <form id="settingsForm" onsubmit="event.preventDefault();saveSettings()">
      <div class="card">
        <div class="card-head">
          <div><h3>Company profile</h3><p>Shown on the sign-in screen, sidebar and reports</p></div>
          <div class="card-actions"><button class="btn" id="settingsSaveBtn" type="submit">Save settings</button></div>
        </div>
        <div class="card-body">
          <div class="form-grid">
            ${field('Company name', inputHtml('company_name', s.company_name), { full: true })}
            ${field('Company email', inputHtml('company_email', s.company_email, { type: 'email' }))}
            ${field('Currency', selectHtml('currency', ['PHP'], s.currency), { hint: 'Amounts are shown in Philippine pesos (₱).' })}
            ${field('Address', textareaHtml('company_address', s.company_address), { full: true })}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Work hours &amp; attendance</h3><p>Used to decide whether a time-in counts as Late</p></div></div>
        <div class="card-body">
          <div class="form-grid-3">
            ${field('Work start', inputHtml('work_start', s.work_start, { type: 'time' }))}
            ${field('Work end', inputHtml('work_end', s.work_end, { type: 'time' }))}
            ${field('Late grace (minutes)', inputHtml('late_grace_minutes', s.late_grace_minutes, { type: 'number', min: '0' }), { hint: 'Punch-ins after start + grace are marked Late.' })}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Payroll rules</h3><p>Daily rate, OT per hour and PH statutory tables</p></div></div>
        <div class="card-body">
          <div class="form-grid-3">
            ${field('Daily rate (₱)', `<input class="input mono" name="daily_rate" id="f_daily_rate" type="number" step="0.01" min="0" value="${attr(s.daily_rate || '0')}">`, { hint: 'When greater than 0, monthly rate = daily rate \u00D7 30; basic pay is prorated by period days.' })}
            ${field('OT rate per hour (₱)', `<input class="input mono" name="ot_rate_per_hour" id="f_ot_rate_per_hour" type="number" step="0.01" min="0" value="${attr(s.ot_rate_per_hour || '0')}">`, { hint: 'OT pay = OT hours \u00D7 this rate. Enter OT hours per payslip (Edit payslip).' })}
            ${field('PhilHealth rate (employee)', `<input class="input mono" name="philhealth_rate" id="f_philhealth_rate" type="number" step="0.001" min="0" value="${attr(s.philhealth_rate || '0.025')}">`, { hint: '0.025 = 2.5% of monthly basic salary.' })}
            ${field('PhilHealth floor (₱)', `<input class="input mono" name="philhealth_floor" id="f_philhealth_floor" type="number" step="0.01" min="0" value="${attr(s.philhealth_floor || '10000')}">`, { hint: 'Salary below this still uses this base.' })}
            ${field('PhilHealth ceiling (₱)', `<input class="input mono" name="philhealth_ceiling" id="f_philhealth_ceiling" type="number" step="0.01" min="0" value="${attr(s.philhealth_ceiling || '100000')}">`, { hint: 'Salary above this is capped at this base.' })}
            ${field('Pag-IBIG rate (employee)', `<input class="input mono" name="pagibig_rate" id="f_pagibig_rate" type="number" step="0.001" min="0" value="${attr(s.pagibig_rate || '0.02')}">`, { hint: '0.02 = 2% of monthly fund salary.' })}
            ${field('Pag-IBIG cap (₱)', `<input class="input mono" name="pagibig_cap" id="f_pagibig_cap" type="number" step="0.01" min="0" value="${attr(s.pagibig_cap || '200')}">`, { hint: 'Maximum monthly employee share (fund salary capped at ₱10,000).' })}
            ${field('Pag-IBIG 1% threshold (₱)', `<input class="input mono" name="pagibig_low_threshold" id="f_pagibig_low_threshold" type="number" step="0.01" min="0" value="${attr(s.pagibig_low_threshold || '1500')}">`, { hint: 'Fund salary at or below this uses 1% employee share.' })}
          </div>
          <div class="alert warn" style="margin-top:16px">
            SSS uses the 2025 onward MSC table (5% employee share) and withholding tax uses the BIR monthly or semi-monthly table automatically. Verify current agency circulars before live payroll.
          </div>
        </div>
      </div>
    </form>`;
}

async function saveSettings() {
  const values = formValues(el('settingsForm'));
  const button = el('settingsSaveBtn');
  btnLoading(button, true);
  try {
    await api('settings-save', { body: values });
    state.settings = { ...state.settings, ...values };
    const company = values.company_name || state.settings.company_name || 'Fightyard HRMS';
    el('brandCompany').textContent = company.length > 22 ? company.slice(0, 22) + '...' : company;
    document.title = company;
    toast('Settings saved.');
    renderSettings();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}
