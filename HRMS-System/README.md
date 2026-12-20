# HRMS-System (front end)

This folder is the browser application for **HRMS - Hardened**.

- `app/index.html` — login screen + single-page app shell
- `app/styles.css` — Horilla-style theme
- `app/js/00-api-url.js` ... `99-init.js` — loaded in numeric order

Run it with the launcher in the project root (`START-HRMS.bat`), which serves
this folder at <http://127.0.0.1:8060/> and the API at
<http://127.0.0.1:8070/api.php>.

Full setup, API, database and role documentation lives in `../Documentation/`
and `../README.md`.
