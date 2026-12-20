/* ============================================================
   MODULE: 00-api-url.js
   Where the PHP API lives. Override without editing this file:
     - open the app with ?api=http://host/path/api.php  (saved)
     - or set localStorage hrms_api
   ============================================================ */
const API_BASE = (function () {
  const q = new URLSearchParams(location.search).get('api');
  if (q) { localStorage.setItem('hrms_api', q); return q; }

  const saved = localStorage.getItem('hrms_api');
  if (saved) return saved;

  // Opened straight from disk -> local PHP API started by start-hrms.bat
  if (location.protocol === 'file:') return 'http://127.0.0.1:8070/api.php';

  // XAMPP / htdocs layout: /HRMS-System/app/... -> /HRMS-Server/api.php
  // Works at the web root or inside a sub-folder, on any port.
  if (/\/HRMS-System(\/|$)/i.test(location.pathname)) {
    return location.origin + location.pathname.replace(/\/HRMS-System(\/.*)?$/i, '/HRMS-Server/api.php');
  }

  // Local dev servers started by start-hrms.bat: app on 8060, API on 8070.
  if (location.port === '8060') {
    return location.protocol + '//' + location.hostname + ':8070/api.php';
  }

 Set window.HRMS_API_URL in index.html or pass ?api=... to use a live API.
  if (/github\.io$/i.test(location.hostname)) {
    return window.HRMS_API_URL || localStorage.getItem('hrms_api') || '';
  }

 Set window.HRMS_API_URL in index.html or pass ?api=... to use a live API.
  if (/github\.io$/i.test(location.hostname)) {
    return window.HRMS_API_URL || localStorage.getItem('hrms_api') || '';
  }

  // Same host, sibling folder (e.g. http://localhost/HRMS-System/app/)
  return location.origin + '/HRMS-Server/api.php';
})();
