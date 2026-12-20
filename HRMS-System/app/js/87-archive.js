/* ============================================================
   MODULE: 87-archive.js
   Superadmin data export and verified historical purge
   ============================================================ */

let _archiveRange = null;
let _archiveData = null;
let _archiveSelected = new Set(['attendance', 'leave', 'activity', 'security']);

function archiveRange() {
  if (!_archiveRange) {
    _archiveRange = { from: addDays(todayISO(), -365), to: todayISO() };
  }
  return _archiveRange;
}

async function renderArchive() {
  if (!isSuperadmin()) {
    el('content').innerHTML = '<div class="card"><div class="card-empty">Only a Superadmin can open the data archive.</div></div>';
    return;
  }
  const range = archiveRange();
  el('content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h3>Data archive</h3><p>Export or permanently purge historical records by date range</p></div>
        <div class="card-actions">
          <button class="btn ghost sm" onclick="exportArchive()">Export selected CSV</button>
          <button class="btn ghost sm" onclick="downloadBackupJson()">Backup JSON</button>
          <button class="btn danger" onclick="openArchivePurge()">Purge selected</button>
        </div>
      </div>
      <div class="toolbar">
        <div><label class="lbl">From</label><input type="date" class="input" id="arcFrom" value="${attr(range.from)}" style="max-width:170px"></div>
        <div><label class="lbl">To</label><input type="date" class="input" id="arcTo" value="${attr(range.to)}" style="max-width:170px"></div>
        <button class="btn ghost sm" onclick="applyArchiveRange()">Apply range</button>
        <div class="grow"></div>
        <div class="muted small" id="archiveResult"></div>
      </div>
      <div id="archiveBody"><div class="card-empty">Loading archive summary...</div></div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>Before you purge</h3><p>This is permanent</p></div></div>
      <div class="card-body">
        <div class="alert warn" style="margin-bottom:0">
          Purging deletes the selected records inside the chosen date range and cannot be undone.
          Export a CSV first if you may need the data. Payroll periods keep their headers after
          their payslips are purged; re-running payroll regenerates them.
        </div>
      </div>
    </div>`;

  loadArchive();
}

function applyArchiveRange() {
  const from = el('arcFrom').value;
  const to = el('arcTo').value;
  if (!from || !to) { toast('Choose a valid date range.', 'err'); return; }
  if (to < from) { toast('End date cannot be before start date.', 'err'); return; }
  _archiveRange = { from, to };
  loadArchive();
}

async function loadArchive() {
  const range = archiveRange();
  try {
    const data = await api('archive-summary', { query: range });
    _archiveData = data;
    drawArchive();
  } catch (err) {
    const body = el('archiveBody');
    if (body) body.innerHTML = `<div class="card-empty"><div class="alert danger" style="text-align:left">${esc(err.message)}</div></div>`;
  }
}

function drawArchive() {
  const body = el('archiveBody');
  if (!body || !_archiveData) return;
  const range = archiveRange();
  const rows = _archiveData.datasets.map(d => {
    const checked = _archiveSelected.has(d.key);
    return `<tr>
      <td><input type="checkbox" class="archive-check" data-key="${attr(d.key)}" ${checked ? 'checked' : ''}
        onchange="toggleArchiveDataset('${attr(d.key)}', this.checked)"></td>
      <td><div class="cell-main">${esc(d.label)}</div><div class="cell-sub">${esc(d.source)}</div></td>
      <td class="right mono">${d.total.toLocaleString()}</td>
      <td class="right mono">${d.in_range === null ? '\u2014' : d.in_range.toLocaleString()}</td>
      <td class="nowrap muted small">${fmtDate(d.first_date)}</td>
      <td class="nowrap muted small">${fmtDate(d.last_date)}</td>
    </tr>`;
  }).join('');
  body.innerHTML = `<div class="table-wrap"><table class="table">
    <thead><tr>
      <th style="width:34px"></th><th>Dataset</th>
      <th class="right">All records</th><th class="right">In range</th>
      <th>Earliest</th><th>Latest</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>
  <div class="card-foot">
    In range: ${fmtDate(range.from)} – ${fmtDate(range.to)} \u00B7 ${_archiveSelected.size} dataset${_archiveSelected.size === 1 ? '' : 's'} selected \u00B7 exports are capped at 50,000 rows per dataset.
  </div>`;
}

function toggleArchiveDataset(key, checked) {
  if (checked) _archiveSelected.add(key); else _archiveSelected.delete(key);
  const foot = document.querySelector('#archiveBody .card-foot');
  const range = archiveRange();
  if (foot) {
    foot.innerHTML = `In range: ${fmtDate(range.from)} – ${fmtDate(range.to)} \u00B7 ${_archiveSelected.size} dataset${_archiveSelected.size === 1 ? '' : 's'} selected \u00B7 exports are capped at 50,000 rows per dataset.`;
  }
}

async function exportArchive() {
  if (!_archiveSelected.size) { toast('Select at least one dataset.', 'err'); return; }
  const range = archiveRange();
  const result = el('archiveResult');
  if (result) result.textContent = 'Preparing export...';
  try {
    let files = 0;
    let rowsTotal = 0;
    for (const key of _archiveSelected) {
      const data = await api('archive-rows', { query: { dataset: key, from: range.from, to: range.to } });
      if (!data.rows.length) continue;
      exportCsv(
        `archive-${key}-${range.from}-to-${range.to}.csv`,
        data.columns,
        data.rows.map(row => data.columns.map(column => row[column]))
      );
      files += 1;
      rowsTotal += data.rows.length;
    }
    if (result) result.textContent = files
      ? `Exported ${rowsTotal.toLocaleString()} rows in ${files} file${files === 1 ? '' : 's'}.`
      : 'No records in this range.';
    toast(files ? 'Archive export downloaded.' : 'No records in this range.');
  } catch (err) {
    if (result) result.textContent = '';
    toast(err.message, 'err');
  }
}

function openArchivePurge() {
  if (!_archiveSelected.size) { toast('Select at least one dataset.', 'err'); return; }
  const range = archiveRange();
  const selected = (_archiveData?.datasets || []).filter(d => _archiveSelected.has(d.key));
  const list = selected.map(d => `<li>${esc(d.label)} \u00B7 <b>${(d.in_range || 0).toLocaleString()}</b> record(s)</li>`).join('');
  openModal(`
    <div class="modal-head">
      <div><h3>Purge historical data</h3><p>${fmtDate(range.from)} – ${fmtDate(range.to)}</p></div>
      <button class="modal-close" onclick="closeModal()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="alert danger">
        These records will be deleted permanently:
        <ul style="margin:8px 0 0 18px">${list}</ul>
      </div>
      <div class="field">
        <label class="lbl">Type <b>PURGE</b> to confirm</label>
        <input class="input mono" id="archiveConfirm" placeholder="PURGE" autocomplete="off">
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn ghost" onclick="closeModal()">Cancel</button>
      <button class="btn danger" id="archivePurgeBtn" onclick="runArchivePurge()">Purge permanently</button>
    </div>`);
}

async function runArchivePurge() {
  if (el('archiveConfirm')?.value.trim() !== 'PURGE') {
    toast('Type PURGE to confirm.', 'err');
    el('archiveConfirm')?.focus();
    return;
  }
  const range = archiveRange();
  const button = el('archivePurgeBtn');
  btnLoading(button, true, 'Purging...');
  try {
    const data = await api('archive-purge', {
      body: {
        datasets: [..._archiveSelected],
        from: range.from,
        to: range.to,
        confirm: 'PURGE',
      },
    });
    const total = Object.values(data.counts || {}).reduce((sum, n) => sum + Number(n || 0), 0);
    toast(`Purged ${total.toLocaleString()} record(s).`);
    closeModal();
    const result = el('archiveResult');
    if (result) result.textContent = `Purged ${total.toLocaleString()} record(s).`;
    loadArchive();
  } catch (err) { toast(err.message, 'err'); btnLoading(button, false); }
}

async function downloadBackupJson() {
  try {
    const data = await api('backup-export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hrms-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup JSON downloaded.');
  } catch (err) { toast(err.message, 'err'); }
}
