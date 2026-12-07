/* Where the web app reads its data (Steps, Guide, Templates, Notices, Links ...).
   Leave both empty to use troubleshooting.xlsx from this GitHub repo.
   Google Sheets setup: see README.md ("ใช้ Google Sheets เป็นฐานข้อมูล"). */
window.PD_CONFIG = {
  // The ID of the Google Sheet: the long text in its address  https://docs.google.com/spreadsheets/d/<THIS PART>/edit
  // The sheet must be shared as "Anyone with the link - Viewer".
  sheetId: '1eR0RFml_iR9xGdfYmfF_hkGWof9GEBwV369ZiVjMBf8',

  // Optional: the "Publish to web" link of the whole workbook as Microsoft Excel (.xlsx). Tried before sheetId.
  xlsxUrl: '',
};
