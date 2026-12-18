/* PD Troubleshooter
 * - Database: troubleshooting.xlsx (sheet "Steps"), read in the browser with SheetJS; data.js is the built-in copy.
 * - Address lists: address-data.js (built from thai_address.xlsx).
 * - Customer / machine details live only in this page's memory. Nothing is stored or sent anywhere.
 */
(function (root) {
  'use strict';

  const VERSION = 'v2026-12-18c';

  /* ---------- text polish: spelling and capital letters for everything shown / put in the case note ---------- */

  // misspelled words in the database (whole word, may contain "-")
  const TYPOS = {
    massage: 'message', barcord: 'barcode', buttton: 'button', callibrate: 'calibrate', cemera: 'camera',
    clealy: 'clearly', damge: 'damage', defautl: 'default', diable: 'disable', dispaly: 'display',
    'e-suuport': 'E-support', ethernal: 'Ethernet', funtion: 'function', hospot: 'hotspot',
    intregate: 'integrate', reintall: 'reinstall', resintall: 'reinstall', resolation: 'resolution',
    unistall: 'uninstall', windwos: 'windows', avaible: 'available', 'unplug-ac': 'unplug AC',
    caplocks: 'Caps Lock', numslock: 'Num Lock', systemtray: 'system tray', taskmanager: 'Task Manager',
    longtime: 'long-time', hwscan: 'hardware scan',
  };
  // short forms and names -> full words / correct capitals (standalone words only)
  const WORDS = {
    mc: 'machine', cs: 'customer', ag: 'agent', req: 'request', rq: 'request', vdo: 'video',
    kb: 'keyboard', tp: 'touchpad', hw: 'hardware', ext: 'external',
    dm: 'Device Manager', lv: 'Lenovo Vantage', bt: 'Bluetooth', wifi: 'Wi-Fi',
    windows: 'Windows', lenovo: 'Lenovo', vantage: 'Vantage', legion: 'Legion', ideapad: 'IdeaPad',
    loq: 'LOQ', novo: 'Novo', fn: 'Fn', win: 'Win', ctrl: 'Ctrl', shift: 'Shift', pnp: 'PnP', ghz: 'GHz',
  };
  ('BIOS UEFI VBIOS SSD RAM USB LAN WLAN GPU CPU LCD LED HDR HDMI DP OS FRU CID ADP BSOD MBR GPT HID VGA SIO DHL PC RMON')
    .split(' ').forEach(function (a) { WORDS[a.toLowerCase()] = a; });

  // "ag req photo > wait cs sent" -> "Agent request photo > wait customer sent"
  function polish(text, noTail) {
    let t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (noTail) t = t.replace(/[\s:>]+$/, '');
    t = t.replace(/[A-Za-z][A-Za-z'-]*/g, function (w) {
      const r = TYPOS[w.toLowerCase()];
      return r === undefined ? w : r;
    });
    t = t.replace(/(?<![A-Za-z0-9])[A-Za-z]+(?![A-Za-z0-9])/g, function (w) {
      const r = WORDS[w.toLowerCase()];
      return r === undefined ? w : r;
    });
    return t.replace(/^([^A-Za-z]*)([a-z])/, function (m, a, b) { return a + b.toUpperCase(); });
  }

  /* ---------- pure logic (also used by the node test) ---------- */

  // [key, label, tone] — tone only affects the button colour. Types and buttons follow the README sheet of the Excel.
  const ACTION = [
    ['fixed', 'Works fine', 'good'], ['persist', 'Still persists', 'bad'],
    ['nodevice', 'No device for test', ''], ['unavailable', 'Not available', ''],
    ['refuse', 'Refuse', ''], ['monitor', 'Monitor', ''],
  ];
  const CHOICES = {
    action:   ACTION,
    command:  ACTION,
    question: [['yes', 'Yes', ''], ['no', 'No', '']],
    confirm:  [['yes', 'Confirmed', 'good'], ['no', 'Not confirmed', 'bad'], ['ack', 'Customer ack', '']],
    request:  [['received', 'Received', 'good'], ['waiting', 'Waiting for customer', '']],
    respond:  [['yes', 'Respond', 'good'], ['no', 'Not respond', 'bad']],
    light:    [['on', 'ON', ''], ['off', 'OFF', '']],
    done:     [['done', 'Done', 'good'], ['nofunction', 'No function', 'bad']],
    detect:   [['yes', 'Detect', 'good'], ['no', 'Not detect', 'bad']],
  };
  const KNOWN_TYPES = ['action', 'question', 'confirm', 'input', 'command', 'request', 'note', 'respond', 'light', 'done', 'detect'];

  function choicesFor(type) { return CHOICES[type] || CHOICES.action; }
  function resultLabel(type, key) {
    const c = choicesFor(type).find(function (x) { return x[0] === key; });
    return c ? c[1] : '';
  }

  function fields(row) {
    const f = {};
    Object.keys(row).forEach(function (k) {
      const n = k.trim().toLowerCase();
      if (n === 'symptom') f.symptom = row[k];
      else if (n === 'step no' || n === 'no') f.no = row[k];
      else if (n === 'step') f.step = row[k];
      else if (n === 'type') f.type = row[k];
      else if (n.indexOf('detail') === 0) f.detail = row[k];
      else if (n === 'note') f.note = row[k];
    });
    return f;
  }

  // rows (from the "Steps" sheet) -> [{name, title, steps:[{no,text,title,type,detail[],note}]}]
  function buildModel(rows) {
    const map = new Map();
    rows.forEach(function (row, idx) {
      const f = fields(row);
      const name = String(f.symptom == null ? '' : f.symptom).trim();
      const text = String(f.step == null ? '' : f.step).trim();
      if (!name || !text) return;
      let type = String(f.type == null ? '' : f.type).trim().toLowerCase();
      if (KNOWN_TYPES.indexOf(type) < 0) type = 'action';
      if (!map.has(name)) map.set(name, []);
      map.get(name).push({
        no: Number(f.no) || 0,
        order: idx,
        text: text,
        title: polish(text),
        type: type,
        detail: String(f.detail == null ? '' : f.detail).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean),
        note: String(f.note == null ? '' : f.note).trim(),
      });
    });
    const out = [];
    map.forEach(function (steps, name) {
      steps.sort(function (a, b) { return ((a.no && b.no) ? a.no - b.no : 0) || a.order - b.order; });
      out.push({ name: name, title: polish(name), steps: steps });
    });
    return out;
  }

  // "11/11, Tha Thong Mai, Kanchanadit, Surat Thani 84290"
  function addressText(c, a) {
    const v = function (x) { return (x || '').trim(); };
    a = a || {};
    const parts = [];
    if (v(c.address)) parts.push(v(c.address).replace(/\s*\n\s*/g, ' '));
    if (a.sub) parts.push(a.sub);
    if (a.district) parts.push(a.district);
    const prov = [a.province, a.zip].filter(Boolean).join(' ');
    if (prov) parts.push(prov);
    return parts.join(', ');
  }

  // "- Power button light: ON" / "- Machine under ADP warranty or not? Yes" / "- Swap outlet: Still persists (note)"
  function stepLines(symptom, results) {
    const v = function (x) { return (x || '').trim(); };
    const lines = [];
    results = results || {};
    symptom.steps.forEach(function (st, i) {
      if (st.type === 'note') return;
      const r = results[i];
      if (!r) return;
      const text = v(r.text);
      const title = polish(st.text, true);
      if (st.type === 'input') {
        if (text) lines.push('- ' + title + ': ' + text);
        return;
      }
      if (!r.result && !text) return;
      const label = r.result ? resultLabel(st.type, r.result) : '';
      let line = '- ' + title;
      if (label) line += (/\?$/.test(title) ? ' ' : ': ') + label;
      if (text) line += ' (' + text + ')';
      lines.push(line);
    });
    return lines;
  }

  /* ---------- templates (editable in the sheets "Note templates" and "Email templates" of troubleshooting.xlsx) ---------- */
  // Built-in copy. The Excel sheets replace it as a whole when they exist and are not empty.
  const D = {
    'Note - New case': [
      '{CHANNEL} >> Case No: {CASE_NO}', '', 'Time/Date: {TIME}', 'Agent Name: {AGENT}', 'Contact ID:',
      'Customer Name: {NAME}', 'Contact Number: {PHONE}', 'Alternative: {ALT}', 'Email: {EMAIL}',
      'Complete Address: {ADDRESS}', '', 'Serial Number: {SERIAL}', 'MTM: {MTM}', 'Model: {MODEL}',
      'Warranty Status (OOW/IW): {WARRANTY}', '', 'Problem Description: {PROBLEM}', '', 'Troubleshoot Notes:',
      '{TROUBLESHOOT}', '',
      'BIOS Updated? (Yes/No)', 'Windows Updated? (Yes/No)', 'Drivers Updated? (Yes/No)', 'Any Hardware Upgrade? (Yes/No)', '',
      'Other Symptoms Checklist:',
      '- Camera, Mic, Speaker and Keyboard Issue? (Yes/No)', '- Wireless/BT Issue? (Yes/No)',
      '- Any Windows related Issue encountered in the past? (Yes/No)', '- Display/Physical Defect Issue? (Yes/No)', '',
      'Customer reject Checklist? (Y/N): N', '',
      'Onsite Checklist :',
      '- Any Special Permissions Required for Field Engineer to enter Customer premises? (Yes/No):',
      '- Bitlocker? (Yes,No):', '', 'FE Remarks: N/A', '', 'Resolution:',
    ].join('\n'),
    'Note - Email phonetic suffix': ' -- email phonetically confirmed',
    'Note - Customer follow up': [
      'Inbound >> Customer follow up case', 'Update by: {AGENT}', 'Time/Date: {TIME}', 'Case: {CASE_NO}', '',
      'Customer Follow up description:', '- ', '', 'Caller Name: {NAME}', 'Contact Number: {PHONE}', '', 'Resolution:',
    ].join('\n'),
    'Note - Agent follow up': [
      'Outbound >> Agent follow up case', 'Follow up by: {AGENT}', 'Time/Date: {TIME}', 'Case: {CASE_NO}', '',
      'Follow up description:', '- Call {PHONE}{K_NAME} Pick-up the call', '', 'Resolution:',
    ].join('\n'),
  };
  const DEFAULT_NOTES = [
    { name: 'New case', text: D['Note - New case'] },
    { name: 'Customer follow up', text: D['Note - Customer follow up'] },
    { name: 'Agent follow up', text: D['Note - Agent follow up'] },
  ];
  const DEFAULT_SUFFIX = D['Note - Email phonetic suffix'];
  const DEFAULT_EMAILS = [
    { name: 'Header', lang: 'th', body: 'เรียน คุณลูกค้า\nขอขอบคุณที่เลือกใช้บริการ Lenovo Technical Support' },
    { name: 'Footer', lang: 'th', body: [
      'ขอขอบคุณและขอแสดงความนับถือ,', '{AGENT}', 'เลอโนโวพรีเมี่ยมแคร์ซัพพอร์ต',
      '1800-012-251 (เบอร์โทรฟรี) 02-028-1508 (คิดค่าบริการตามระบบเครือข่าย)',
      'บริการตลอด 24 ชั่วโมง ทุกวัน (รวมวันหยุดนักขัตฤกษ์)', 'อีเมล: premcareth@lenovo.com', '',
      'เลอโนโวเทคนิคอลซัพพอร์ต สำหรับผลิตภัณฑ์เลอโนโวของลูกค้าทั่วไปและกลุ่มองค์กร:',
      '1800-012-220 (เบอร์โทรฟรี) 0-2104-0792 (คิดค่าบริการตามระบบเครือข่าย)',
      'บริการทุกวันจันทร์ - ศุกร์ 9:00น. - 18:00น. (ปิดวันหยุดราชการ)',
      'อีเมล: aseanth@lenovo.com', 'เว็บไซต์: https://support.lenovo.com', '',
      'หากเจ้าหน้าที่ฝ่ายสนับสนุนด้านเทคนิคไม่สามารถแก้ไขข้อกังวลของคุณได้คุณสามารถติดต่อผู้จัดการของเราโดยตรงทางอีเมล: CAP_manager@lenovo.com',
    ].join('\n') },
    { name: 'Header', lang: 'en', body: 'Dear Valued Customer,\nThank you for contacting Lenovo Technical Support.' },
    { name: 'Footer', lang: 'en', body: [
      'Thank you and best regards,', '{AGENT}', 'Lenovo Premium Care Support',
      '1800-012-251 (toll-free) 02-028-1508 (charged according to your network provider)',
      'Available 24 hours a day, every day (including public holidays)', 'Email: premcareth@lenovo.com', '',
      'Lenovo Technical Support for Lenovo products, for consumers and organizations:',
      '1800-012-220 (toll-free) 0-2104-0792 (charged according to your network provider)',
      'Monday - Friday, 9:00 - 18:00 (closed on public holidays)',
      'Email: aseanth@lenovo.com', 'Website: https://support.lenovo.com', '',
      'If our technical support team is unable to resolve your concern, you may contact our manager directly by email: CAP_manager@lenovo.com',
    ].join('\n') },
    { name: 'Troubleshooting steps', lang: 'th', subject: 'Lenovo Technical Support - Case No. {CASE_NO}',
      lead: 'ทางทีมงานขอความกรุณาท่านดำเนินการตรวจสอบและแก้ไขปัญหาเบื้องต้นตามขั้นตอนดังต่อไปนี้:',
      step: 'ขั้นตอนที่ {N}: {HEADING}', sym: 'อาการที่ {N}: {SYMPTOM}',
      body: [
        '{HEADER}', '', 'เพื่อเป็นการติดตามและดำเนินการด้านการสนับสนุนทางเทคนิค กรุณาตรวจสอบรายละเอียดเคสดังต่อไปนี้:',
        'Case No.: {CASE_NO}', 'Serial No.: {SERIAL}', 'Problem: {PROBLEM}', '', '{CONTENT}', '',
        'หมายเหตุสำคัญก่อนการเปลี่ยนอุปกรณ์',
        '- โปรดทราบว่าอีเมลใด ๆ ที่มีไฟล์แนบเกินกว่า 15 MB จะไม่สามารถส่งถึงเราได้ เนื่องจากข้อจำกัดของขนาดไฟล์แนบ',
        '- หากเครื่องมีการเปิดใช้งาน BitLocker แนะนำให้ลูกค้าทำการ Suspend BitLocker ทุกครั้ง เนื่องจากการเปลี่ยน Mainboard หรือ Storage จะมีผลโดยตรงต่อ BitLocker, Microsoft Office (Account Sign-in), AutoPilot และระบบความปลอดภัยอื่น ๆ ของ Mainboard',
        '- กรุณาเตรียม User ID และ Password ให้พร้อมสำหรับการ Activate / Log-in หลังการเปลี่ยนอุปกรณ์',
        '- แนะนำให้ทำการสำรองข้อมูล (Backup) ทุกครั้งก่อนที่ช่างจะเข้าบริการ Onsite เพื่อป้องกันความเสียหายหรือข้อมูลสูญหาย',
        '', '{FOOTER}',
      ].join('\n') },
    { name: 'Troubleshooting steps', lang: 'en', subject: 'Lenovo Technical Support - Case No. {CASE_NO}',
      lead: 'Please carry out the following basic troubleshooting steps:',
      step: 'Step {N}: {HEADING}', sym: 'Symptom {N}: {SYMPTOM}',
      body: [
        '{HEADER}', '', 'For follow-up and technical support, please review the case details below:',
        'Case No.: {CASE_NO}', 'Serial No.: {SERIAL}', 'Problem: {PROBLEM}', '', '{CONTENT}', '',
        'Important notes before any part replacement',
        '- Please note that any email with attachments larger than 15 MB cannot be delivered to us because of the attachment size limit.',
        '- If BitLocker is enabled on your device, we recommend suspending BitLocker every time, because replacing the Mainboard or Storage directly affects BitLocker, Microsoft Office (account sign-in), AutoPilot and other Mainboard-related security features.',
        '- Please have your User ID and Password ready for activation / log-in after the replacement.',
        '- Please back up your data before the engineer visits for onsite service, to prevent damage or data loss.',
        '', '{FOOTER}',
      ].join('\n') },
  ];
  const DEFAULT_SUBJECT = 'Lenovo Technical Support - Case No. {CASE_NO}';
  let NOTES = DEFAULT_NOTES.slice();
  let SUFFIX = DEFAULT_SUFFIX;
  let EMAILS = DEFAULT_EMAILS.slice();

  const cell = function (x) { return x == null ? '' : String(x).replace(/\r\n?/g, '\n'); };
  const lower = function (r) {
    const f = {};
    Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k]; });
    return f;
  };
  // rows of the "Note templates" sheet [{Name, Text}]. Names starting with "(" are settings, not note types.
  function setNoteTemplates(rows) {
    const list = [];
    let suffix = null;
    (rows || []).forEach(function (r) {
      const f = lower(r), name = cell(f.name).trim(), text = cell(f.text);
      if (!name || text.trim() === '') return;
      if (name.toLowerCase() === '(email phonetic suffix)') suffix = text;
      else if (name.charAt(0) !== '(') list.push({ name: name, text: text });
    });
    NOTES = list.length ? list : DEFAULT_NOTES.slice();
    SUFFIX = suffix == null ? DEFAULT_SUFFIX : suffix;
    return NOTES.length;
  }
  // rows of the "Email templates" sheet [{Template, Language, Subject, Body, Lead, Step title, Symptom title}]
  function setEmailTemplates(rows) {
    const list = [];
    (rows || []).forEach(function (r) {
      const f = lower(r), name = cell(f.template).trim(), body = cell(f.body);
      let lang = cell(f.language).trim().toLowerCase();
      lang = /^(th|thai|ไทย)/.test(lang) ? 'th' : /^(en|eng)/.test(lang) ? 'en' : '';
      if (!name || !lang || body.trim() === '') return;
      list.push({ name: name, lang: lang, body: body, subject: cell(f.subject).trim(), lead: cell(f.lead),
        step: cell(f['step title']), sym: cell(f['symptom title']) });
    });
    EMAILS = list.length ? list : DEFAULT_EMAILS.slice();
    return EMAILS.length;
  }
  // names of the e-mail templates written in `lang` (not Header / Footer)
  function emailNames(lang) {
    const out = [];
    EMAILS.forEach(function (e) {
      if (e.lang === lang && !/^(header|footer)$/i.test(e.name) && out.indexOf(e.name) < 0) out.push(e.name);
    });
    return out;
  }
  function noteNames() { return NOTES.map(function (n) { return n.name; }); }
  function today() {
    const d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  // {NAME} -> value. Unknown {words} stay as typed.
  function fill(tpl, vars) {
    return String(tpl).replace(/\{([A-Z_]+)\}/g, function (all, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : all;
    });
  }

  // s.symptoms = [{symptom: <model symptom> | null, results: {stepIndex: {result, text}}}]
  function buildNote(s) {
    const v = function (x) { return (x || '').trim(); };
    const c = s.customer, m = s.machine;
    const k = s.case || {};
    const body = [];
    let n = 0;
    (s.symptoms || []).forEach(function (sl) {
      if (!sl.symptom) return;
      n++;
      body.push('Symptom ' + n + ': ' + sl.symptom.title);
      const lines = stepLines(sl.symptom, sl.results);
      if (lines.length) lines.forEach(function (x) { body.push(x); });
      else body.push('-');
    });
    const vars = {
      CHANNEL: v(k.channel) ||'Channel', CASE_NO: v(k.no), TIME: v(k.time), AGENT: v(k.agent),
      NAME: v(c.name), PHONE: v(c.phone), ALT: v(c.alt) || 'N',
      EMAIL: v(c.email) + (v(c.email) && c.phonetic ? SUFFIX : ''),
      ADDRESS: addressText(c, s.addr),
      SERIAL: v(m.serial).toUpperCase(), MTM: v(m.mtm).toUpperCase(), MODEL: v(m.model), WARRANTY: v(m.warranty),
      PROBLEM: v(s.problem), K_NAME: v(c.name) ? ' > K. ' + v(c.name) : '',
      TROUBLESHOOT: body.length ? body.join('\n') : '-',
    };
    vars.DATE = today();
    const tp = NOTES.filter(function (n) { return n.name === s.noteType; })[0] || NOTES[0];
    return fill(tp.text, vars);
  }


  /* ---------- keep manual edits of the case note while it keeps updating (3-way line merge) ---------- */

  // changes of `other` compared with `base`: [{s, e, lines}] = base[s..e) replaced by lines
  function hunks(base, other) {
    const n = base.length, m = other.length;
    const d = [];
    for (let i = 0; i <= n; i++) d.push(new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        d[i][j] = base[i] === other[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
      }
    }
    const out = [];
    let i = 0, j = 0, cur = null;
    const flush = function () { if (cur) { out.push(cur); cur = null; } };
    while (i < n || j < m) {
      if (i < n && j < m && base[i] === other[j]) { flush(); i++; j++; continue; }
      if (!cur) cur = { s: i, e: i, lines: [] };
      if (j < m && (i >= n || d[i][j + 1] >= d[i + 1][j])) { cur.lines.push(other[j]); j++; }
      else { i++; cur.e = i; }
    }
    flush();
    return out;
  }

  // base = note as last generated, mine = note in the box (maybe edited), theirs = note generated now.
  // Keeps the user's edits and adds what changed in the fields. If both changed the same line, the new data wins.
  function mergeNote(base, mine, theirs) {
    if (mine === base) return theirs;
    if (theirs === base) return mine;
    const B = base.split('\n');
    const A = hunks(B, mine.split('\n')), T = hunks(B, theirs.split('\n'));
    const out = [];
    let pos = 0, ia = 0, it = 0;
    const apply = function (h) {
      while (pos < h.s) out.push(B[pos++]);
      h.lines.forEach(function (x) { out.push(x); });
      if (h.e > pos) pos = h.e;
    };
    while (ia < A.length || it < T.length) {
      const a = A[ia], t = T[it];
      if (!t) { apply(a); ia++; continue; }
      if (!a) { apply(t); it++; continue; }
      const insA = a.s === a.e, insT = t.s === t.e;
      if (insA && insT && a.s === t.s) { apply(a); apply(t); ia++; it++; continue; }   // both added lines at the same place: keep both
      if (a.s < t.e && t.s < a.e) { ia++; continue; }                                   // same lines changed twice: new data wins
      if (a.s < t.s || (a.s === t.s && insA)) { apply(a); ia++; } else { apply(t); it++; }
    }
    while (pos < B.length) out.push(B[pos++]);
    return out.join('\n');
  }


  /* ---------- e-mail draft (Thai / English) ---------- */
  const TH_SYMPTOM = {
 "ADP": "การขอใช้สิทธิ์ประกันอุบัติเหตุ (ADP)",
 "reset windows password": "ไม่สามารถเข้าสู่ระบบ Windows ได้ / ต้องการรีเซ็ตรหัสผ่าน Windows",
 "Battery cannot be charge": "แบตเตอรี่ไม่สามารถชาร์จได้",
 "No power": "เครื่องเปิดไม่ติด",
 "Power on no display": "เครื่องเปิดติดแต่หน้าจอไม่แสดงภาพ",
 "Abnormal line": "หน้าจอมีเส้นผิดปกติ",
 "Touchpad not working": "ทัชแพดใช้งานไม่ได้",
 "Touchpad cannot right/left click": "ทัชแพดไม่สามารถคลิกซ้าย/ขวาได้",
 "External mouse not work": "เมาส์ภายนอกใช้งานไม่ได้",
 "Few Keys auto type": "แป้นพิมพ์บางปุ่มพิมพ์เอง",
 "Few keys not working": "แป้นพิมพ์บางปุ่มใช้งานไม่ได้",
 "All Keyboard not working": "แป้นพิมพ์ใช้งานไม่ได้ทั้งหมด",
 "Ext Keyboard not work": "แป้นพิมพ์ภายนอกใช้งานไม่ได้",
 "Cannot boot to windows": "เครื่องไม่สามารถบูตเข้า Windows ได้",
 "Camera not work": "กล้องใช้งานไม่ได้",
 "Display flickering": "หน้าจอคอมพิวเตอร์มีอาการกระพริบ",
 "Cannot power on with battery only": "เครื่องไม่สามารถเปิดด้วยแบตเตอรี่อย่างเดียวได้",
 "Battery Drain fast": "แบตเตอรี่หมดเร็วผิดปกติ",
 "Auto shutdown after loading to windows": "เครื่องดับเองหลังเข้า Windows",
 "Auto restart": "เครื่องรีสตาร์ทเอง",
 "Freeze during operate / Slow performance": "เครื่องค้างหรือทำงานช้าระหว่างใช้งาน",
 "Noise sound from speaker": "ลำโพงมีเสียงรบกวน",
 "Speaker no sound": "ลำโพงไม่มีเสียง",
 "microphone not work": "ไมโครโฟนใช้งานไม่ได้",
 "Bluetooth connected": "การเชื่อมต่อ Bluetooth ผิดปกติ",
 "Overheating": "เครื่องมีความร้อนสูงผิดปกติ",
 "USB not work": "พอร์ต USB ใช้งานไม่ได้",
 "Fan noise / high speed": "พัดลมมีเสียงดังหรือหมุนเร็วผิดปกติ",
 "WIFI not detect": "ไม่พบสัญญาณ Wi-Fi",
 "WIFI speed drop": "ความเร็ว Wi-Fi ลดลง",
 "Touchscreen": "หน้าจอสัมผัสใช้งานไม่ได้",
 "Dim Display": "หน้าจอมืด",
 "LAN not work": "พอร์ต LAN ใช้งานไม่ได้",
 "Secure boot": "ไม่สามารถเปิดใช้งาน Secure Boot ได้",
 "System cannot shutdown or mc shutdown but power still deliver": "ปิดเครื่องไม่สนิท หรือปิดเครื่องแล้วไฟยังติดอยู่",
 "GPU not detect": "ตรวจไม่พบการ์ดจอ",
 "RMON": "จอภาพ Lenovo ผิดปกติและต้องการเปลี่ยนจอ",
 "Slow boot Logo Lenovo": "เครื่องค้างที่โลโก้ Lenovo หรือบูตช้า",
 "Blacklight Keyboard": "ไฟแป้นพิมพ์ (Backlight) ไม่ติด",
 "Cannot adjust LCD brightness": "ไม่สามารถปรับความสว่างหน้าจอได้",
 "Cannot connect to Ext Monitor": "ไม่สามารถเชื่อมต่อจอภายนอกได้",
 "Cannot connected 5G WIFI": "ไม่สามารถเชื่อมต่อ Wi-Fi 5GHz ได้",
 "Fan no spin": "พัดลมไม่หมุน"
};

  const TH_BASE = Object.assign({}, TH_SYMPTOM);
  // rows of the "Symptom names" sheet [{Symptom, Thai name}] -> Thai symptom names used in the e-mail
  function setNames(rows) {
    Object.keys(TH_SYMPTOM).forEach(function (k) { delete TH_SYMPTOM[k]; });
    Object.assign(TH_SYMPTOM, TH_BASE);
    (rows || []).forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k]; });
      const a = String(f.symptom == null ? '' : f.symptom).trim(), th = String(f['thai name'] == null ? '' : f['thai name']).trim();
      if (a && th) TH_SYMPTOM[a] = th;
    });
  }
  // Guide sheet rows -> {symptom: {intro, closing, steps:[{aud, head:{th,en}, text:{th,en}}]}}
  function buildGuide(rows) {
    const g = {};
    const str = function (x) { return x == null ? '' : String(x).trim(); };
    rows.forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k]; });
      const name = str(f.symptom);
      if (!name) return;
      const e = g[name] || (g[name] = { intro: {}, closing: {}, steps: [] });
      let no = str(f['step no']);
      if (no === '') {   // Google blanks text in a column that is mostly numbers: work out Intro / Closing from the row
        const h = (str(f.heading) + ' ' + str(f['heading (en)'])).toLowerCase();
        if (/ข้อความเริ่มต้น|opening message/.test(h)) no = 'Intro';
        else if (/ข้อความปิดท้าย|closing message/.test(h)) no = 'Closing';
        else no = e.steps.length ? 'Closing' : 'Intro';
      }
      const th = str(f['instructions (step by step)']), en = str(f['instructions (en)']);
      if (no === 'Intro') e.intro = { th: th, en: en };
      else if (no === 'Closing') e.closing = { th: th, en: en };
      else e.steps.push({ aud: str(f.audience) || 'Customer', head: { th: str(f.heading), en: str(f['heading (en)']) }, text: { th: th, en: en } });
    });
    return g;
  }

  // "Guide_FullText" rows [{Symptom, Symptom (Thai), Full message ... (Thai), Full message ... (English)}]:
  // one ready-made customer message per symptom. Used for symptoms that have no rows in the "Guide" sheet
  // (e.g. a new symptom), and its Thai name fills a missing entry of "Symptom names".
  function addFullText(guide, rows) {
    const g = Object.assign({}, guide || {});
    (rows || []).forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k] == null ? '' : String(r[k]).trim(); });
      const name = f.symptom;
      if (!name) return;
      if (f['symptom (thai)'] && !TH_SYMPTOM[name]) TH_SYMPTOM[name] = f['symptom (thai)'];
      const pick = function (lang) {
        const k = Object.keys(f).filter(function (x) { return x.indexOf('full message') === 0 && x.indexOf('(' + lang + ')') > 0; })[0];
        return k ? f[k] : '';
      };
      const th = pick('thai'), en = pick('english');
      const old = g[name];
      if ((!old || !old.steps.length) && (th || en)) g[name] = { intro: {}, closing: {}, steps: [], full: { th: th, en: en } };
    });
    return g;
  }

  // s = same shape as buildNote (customer, machine, case, symptoms, guide). The content is the step-by-step guide
  // of the chosen symptoms (what the customer should do), not the results the agent clicked.
  function emailTemplate(lang, name) {
    return EMAILS.filter(function (e) { return e.lang === lang && e.name === name; })[0]
      || EMAILS.filter(function (e) { return e.lang === lang && !/^(header|footer)$/i.test(e.name); })[0]
      || { name: '', lang: lang, body: '{CONTENT}' };
  }
  function emailPart(lang, name) {
    const e = EMAILS.filter(function (x) { return x.lang === lang && x.name.toLowerCase() === name; })[0];
    return e ? e.body : '';
  }
  // s = same shape as buildNote (customer, machine, case, symptoms, guide). The content is the step-by-step guide
  // of the chosen symptoms (what the customer should do), not the results the agent clicked.
  function emailContent(s, lang, T) {
    T = T || emailTemplate(lang);
    const items = (s.symptoms || []).filter(function (sl) { return sl.symptom && s.guide && s.guide[sl.symptom.name]; });
    if (!items.length) return '';
    const L = items.some(function (sl) { return !s.guide[sl.symptom.name].full; }) ? [T.lead || '', ''] : [];
    items.forEach(function (sl, i) {
      const g = s.guide[sl.symptom.name];
      if (items.length > 1) L.push(fill(T.sym || 'Symptom {N}: {SYMPTOM}', { N: String(i + 1), SYMPTOM: lang === 'th' ? (TH_SYMPTOM[sl.symptom.name] || sl.symptom.title) : sl.symptom.title }), '');
      if (g.full) { L.push(g.full[lang] || g.full.th || g.full.en, ''); return; }
      let k = 0;
      g.steps.forEach(function (st) {
        if (st.aud !== 'Customer') return;
        k++;
        L.push(fill(T.step || 'Step {N}: {HEADING}', { N: String(k), HEADING: st.head[lang] || st.head.th }), st.text[lang] || st.text.th, '');
      });
    });
    const cl = s.guide[items[items.length - 1].symptom.name].closing;
    if (cl && (cl[lang] || cl.th)) L.push(cl[lang] || cl.th);
    else L.pop();
    return L.join('\n');
  }
  function emailProblem(s, lang) {
    return (s.symptoms || []).filter(function (sl) { return sl.symptom; }).map(function (sl) {
      return lang === 'th' ? (TH_SYMPTOM[sl.symptom.name] || sl.symptom.title) : sl.symptom.title;
    }).join(', ');
  }
  function buildEmail(s, lang, content, name) {
    const v = function (x) { return (x || '').trim(); };
    const k = s.case || {}, T = emailTemplate(lang, name);
    const vars = {
      CASE_NO: v(k.no), SERIAL: v((s.machine || {}).serial).toUpperCase(), PROBLEM: emailProblem(s, lang), AGENT: v(k.agent),
      PHONE: v((s.customer || {}).phone), NAME: v((s.customer || {}).name), DATE: today(),
    };
    const vars2 = Object.assign({}, vars, {
      HEADER: fill(emailPart(lang, 'header'), vars), FOOTER: fill(emailPart(lang, 'footer'), vars),
    });
    let body = fill(T.body, vars2);
    // {CONTENT} last, so text inside the steps is never treated as a placeholder
    if (body.indexOf('{CONTENT}') >= 0) body = body.split('{CONTENT}').join(content === undefined ? emailContent(s, lang, T) : content);
    return { subject: fill(T.subject || DEFAULT_SUBJECT, vars), body: body };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      buildModel: buildModel, buildNote: buildNote, resultLabel: resultLabel, stepLines: stepLines,
      addressText: addressText, polish: polish, buildGuide: buildGuide, linkRows: linkRows, addFullText: addFullText, csvRows: csvRows, noticeRows: noticeRows, fileRows: fileRows, fileHref: fileHref, DEFAULT_NOTES: DEFAULT_NOTES, DEFAULT_EMAILS: DEFAULT_EMAILS, DEFAULT_SUFFIX: DEFAULT_SUFFIX, setNoteTemplates: setNoteTemplates, setEmailTemplates: setEmailTemplates, setNames: setNames, noteNames: noteNames, emailNames: emailNames, mergeNote: mergeNote, buildEmail: buildEmail, CHOICES: CHOICES,
    };
  }
  if (typeof document === 'undefined') return;

  // rows of the "Links" sheet [{Category, Title, URL, Note}] -> clean list
  function linkRows(rows) {
    const out = [];
    (rows || []).forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k] == null ? '' : String(r[k]).trim(); });
      if (!f.url) return;
      let url = f.url;
      if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
      if (!/^(https?|mailto|file):/i.test(url)) return;
      out.push({ cat: f.category || 'Other', title: f.title || f.url, url: url, note: f.note || '' });
    });
    return out;
  }

  // rows of the "Notices" sheet [{Category, Title, Content}] -> list (a row needs a Title)
  function noticeRows(rows) {
    const out = [];
    (rows || []).forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k] == null ? '' : String(r[k]).replace(/\r\n?/g, '\n'); });
      const title = (f.title || '').trim();
      if (!title) return;
      out.push({ cat: (f.category || '').trim() || 'Other', title: title, content: f.content || '' });
    });
    return out;
  }

  // CSV text -> array of row objects (first row = headers). Handles quotes, commas and line breaks inside cells.
  function csvRows(text) {
    const rows = [];
    let row = [], cur = '', q = false;
    const s = String(text).replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        row.push(cur); cur = ''; rows.push(row); row = [];
      } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    if (!rows.length) return [];
    const head = rows[0];
    return rows.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); }).map(function (r) {
      const o = {};
      head.forEach(function (h, i) { o[h] = r[i] == null ? '' : r[i]; });
      return o;
    });
  }

  // Share link / path in the "File" column -> address the browser can download from
  function fileHref(file) {
    const u = String(file || '').trim();
    if (!/^https?:\/\//i.test(u)) return u;                       // a path inside the GitHub project
    let m;
    if ((m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/)) || (m = u.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/))) {
      return 'https://drive.google.com/uc?export=download&id=' + m[1];
    }
    if ((m = u.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]+)/))) {
      return 'https://docs.google.com/' + m[1] + '/d/' + m[2] + '/export?format=' + { document: 'docx', spreadsheets: 'xlsx', presentation: 'pptx' }[m[1]];
    }
    if (/^https?:\/\/(1drv\.ms|onedrive\.live\.com)\//i.test(u)) {       // OneDrive (personal)
      const b64 = btoa(unescape(encodeURIComponent(u))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      return 'https://api.onedrive.com/v1.0/shares/u!' + b64 + '/root/content';
    }
    if (/\.sharepoint\.com\//i.test(u) && !/[?&]download=1/.test(u)) return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'download=1';
    return u;
  }
  function fileTypes() {
    return { pdf: ['📕', 'PDF'], doc: ['📄', 'Word'], docx: ['📄', 'Word'], xls: ['📊', 'Excel'], xlsx: ['📊', 'Excel'],
    csv: ['📊', 'CSV'], ppt: ['📽', 'PowerPoint'], pptx: ['📽', 'PowerPoint'], png: ['🖼', 'Image'], jpg: ['🖼', 'Image'],
    jpeg: ['🖼', 'Image'], gif: ['🖼', 'Image'], webp: ['🖼', 'Image'], zip: ['🗜', 'ZIP'], txt: ['📝', 'Text'] };
  }
  // rows of the "Files" sheet [{Category, Title, File, Type, Note}] -> list (a row needs Title and File)
  function fileRows(rows) {
    const out = [];
    (rows || []).forEach(function (r) {
      const f = {};
      Object.keys(r).forEach(function (k) { f[k.trim().toLowerCase()] = r[k] == null ? '' : String(r[k]).trim(); });
      if (!f.title || !f.file) return;
      const local = !/^[a-z][a-z0-9+.-]*:/i.test(f.file);
      if (!local && !/^https?:\/\//i.test(f.file)) return;             // only web links or project paths
      if (local && /(^|[\\/])\.\.([\\/]|$)/.test(f.file)) return;     // no ../ paths
      const path = f.file.split(/[?#]/)[0];
      const ext = (f.type || (/\.[a-z0-9]{2,5}$/i.test(path) ? path.split('.').pop() : '')).toLowerCase().replace(/^\./, '');
      const t = fileTypes()[ext] || ['📎', ext ? ext.toUpperCase() : 'File'];
      out.push({ id: out.length, cat: f.category || 'Other', title: f.title, note: f.note || '', local: local,
        href: fileHref(f.file), icon: t[0], kind: t[1], name: local ? path.split('/').pop() : '' });
    });
    return out;
  }

  /* ---------- browser UI ---------- */

  const $ = function (id) { return document.getElementById(id); };

  function el(tag, props, kids) {
    const e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'text') e.textContent = props[k];
      else if (k === 'class') e.className = props[k];
      else e.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (kid) { if (kid) e.appendChild(kid); });
    return e;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const ta = el('textarea', { style: 'position:fixed;opacity:0' });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }
  // Copy as plain text AND as HTML (one <div> per line, <br> for empty lines): rich-text editors (Outlook, CRM
  // timelines, web mail) drop single blank lines when they receive plain text only.
  function copyRich(text) {
    const esc = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    const html = text.split(/\r?\n/).map(function (l) {
      if (!l.trim()) return '<div><br></div>';
      return '<div>' + esc(l).replace(/^ +/, function (m) { return '&nbsp;'.repeat(m.length); }) + '</div>';
    }).join('');
    if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
      try {
        return navigator.clipboard.write([new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        })]).catch(function () { return copyText(text); });
      } catch (e) { /* fall through */ }
    }
    return copyText(text);
  }
  function flash(btn, msg) {
    const old = btn.textContent;
    btn.textContent = msg;
    setTimeout(function () { btn.textContent = old; }, 1200);
  }

  /* Type-to-search dropdown.
   * opts.items()    -> [{label, value, hay?, meta?}]   (hay = extra text that also matches the typed words)
   * opts.onSelect() -> called with the chosen item (or null when cleared); return false to refuse the change
   */
  let comboSeq = 0;
  function combobox(opts) {
    const id = 'cb' + (++comboSeq);
    const input = el('input', {
      type: 'text', class: 'combo-input', role: 'combobox', autocomplete: 'off', spellcheck: 'false',
      'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id + '-list',
      placeholder: opts.placeholder || 'Type to search',
    });
    const list = el('ul', { class: 'combo-list', role: 'listbox', id: id + '-list', hidden: '' });
    const wrap = el('div', { class: 'combo' }, [input, list]);
    let selected = null, shown = [], hi = -1, isOpen = false;

    function matches() {
      const items = opts.items();
      const raw = input.value.trim().toLowerCase();
      if (!raw || (selected && raw === selected.label.toLowerCase())) return items;   // nothing typed: show everything
      // Thai place names are often typed with a prefix (ตำบล / อำเภอ / จังหวัด / ต. / อ. / จ.): ignore it
      const q = raw.replace(/^(ตำบล|แขวง|อำเภอ|เขต|จังหวัด|ต\.|อ\.|จ\.)\s*/, '') || raw;
      const starts = [], rest = [];
      items.forEach(function (it) {
        if ((it.label + ' ' + (it.hay || '')).toLowerCase().indexOf(q) < 0) return;
        (it.label.toLowerCase().indexOf(q) === 0 || (it.th && it.th.indexOf(q) === 0) ? starts : rest).push(it);
      });
      return starts.concat(rest);
    }
    function render() {
      const all = matches();
      shown = all.slice(0, 200);
      list.textContent = '';
      if (!shown.length) {
        list.appendChild(el('li', { class: 'combo-empty', text: 'No match' }));
        input.removeAttribute('aria-activedescendant');
        return;
      }
      if (hi >= shown.length) hi = shown.length - 1;
      shown.forEach(function (it, i) {
        const on = !!selected && selected.value === it.value;
        const li = el('li', {
          role: 'option', id: id + '-' + i, 'aria-selected': on ? 'true' : 'false',
          class: 'combo-opt' + (i === hi ? ' hi' : '') + (on ? ' sel' : ''),
        }, [el('span', { text: it.label }), it.meta ? el('span', { class: 'meta', text: it.meta }) : null]);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choose(it); });
        list.appendChild(li);
      });
      if (all.length > shown.length) list.appendChild(el('li', { class: 'combo-empty', text: (all.length - shown.length) + ' more … keep typing to narrow the list' }));
      if (hi >= 0) {
        input.setAttribute('aria-activedescendant', id + '-' + hi);
        const h = list.children[hi];
        if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' });
      }
    }
    function openList(firstHi) {
      isOpen = true;
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      hi = -1;
      render();
      if (firstHi !== undefined) hi = firstHi;
      else if (selected) hi = shown.findIndex(function (it) { return it.value === selected.value; });
      render();
    }
    function closeList() {
      isOpen = false;
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }
    function choose(it) {
      const prev = selected;
      if (opts.onSelect(it) === false) { input.value = prev ? prev.label : ''; closeList(); return; }
      selected = it;
      input.value = it.label;
      closeList();
    }
    function clearSelection() {
      if (!selected) return;
      const prev = selected;
      if (opts.onSelect(null) === false) { input.value = prev.label; return; }
      selected = null;
    }

    list.addEventListener('mousedown', function (e) { e.preventDefault(); });   // keep focus while clicking the list / scrollbar
    input.addEventListener('focus', function () { input.select(); openList(); });
    input.addEventListener('click', function () { if (!isOpen) openList(); });
    input.addEventListener('input', function () {
      if (!isOpen) { openList(0); return; }
      hi = 0;
      render();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!isOpen) { openList(); return; }
        hi = Math.min(shown.length - 1, hi + 1);
        render();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) { openList(); return; }
        hi = Math.max(0, hi - 1);
        render();
      } else if (e.key === 'Enter') {
        if (!isOpen) return;
        e.preventDefault();
        const it = shown[hi >= 0 ? hi : (shown.length === 1 ? 0 : -1)];
        if (it) choose(it);
      } else if (e.key === 'Escape') {
        input.value = selected ? selected.label : '';
        closeList();
      }
    });
    input.addEventListener('blur', function () {
      const t = input.value.trim().toLowerCase();
      closeList();
      if (!t) { clearSelection(); return; }                                   // emptied the box = clear the choice
      if (selected && t === selected.label.toLowerCase()) return;
      const exact = opts.items().filter(function (it) { return it.label.toLowerCase() === t; });
      if (exact.length === 1) { choose(exact[0]); return; }                   // typed the full name
      input.value = selected ? selected.label : '';                           // otherwise go back to the last choice
    });

    return {
      el: wrap,
      input: input,
      set: function (it) { selected = it || null; input.value = it ? it.label : ''; },
      reset: function (disabled) { selected = null; input.value = ''; closeList(); input.disabled = !!disabled; },
    };
  }

  /* Multi-select type-to-search box: chosen items show as chips with a remove (x) button.
   * opts.items()    -> [{label, value, hay?, meta?}]  items still available
   * opts.chips()    -> [{label, key}]                 items already chosen
   * opts.onAdd(it), opts.onRemove(key) (return false to refuse)
   */
  function tagbox(opts) {
    const id = 'tb' + (++comboSeq);
    const chipsEl = el('span', { class: 'chips' });
    const input = el('input', {
      type: 'text', class: 'tag-input', role: 'combobox', autocomplete: 'off', spellcheck: 'false',
      'aria-expanded': 'false', 'aria-controls': id + '-list', placeholder: opts.placeholder || 'Select or search options',
    });
    const box = el('div', { class: 'tagbox' }, [chipsEl, input, el('span', { class: 'chev', text: '▾' })]);
    const list = el('ul', { class: 'combo-list', role: 'listbox', id: id + '-list', hidden: '' });
    const wrap = el('div', { class: 'combo' }, [box, list]);
    let shown = [], hi = 0, isOpen = false;

    function renderChips() {
      chipsEl.textContent = '';
      opts.chips().forEach(function (c) {
        const x = el('button', { type: 'button', class: 'chip-x', text: '×', title: 'Remove', 'aria-label': 'Remove ' + c.label, tabindex: '-1' });
        x.addEventListener('mousedown', function (e) { e.preventDefault(); });
        x.addEventListener('click', function (e) {
          e.stopPropagation();
          if (opts.onRemove(c.key) !== false) refresh();
        });
        chipsEl.appendChild(el('span', { class: 'chip' }, [el('span', { text: c.label }), x]));
      });
      input.placeholder = opts.chips().length ? '' : (opts.placeholder || 'Select or search options');
    }
    function matches() {
      const items = opts.items(), q = input.value.trim().toLowerCase();
      if (!q) return items;
      const starts = [], rest = [];
      items.forEach(function (it) {
        if ((it.label + ' ' + (it.hay || '')).toLowerCase().indexOf(q) < 0) return;
        (it.label.toLowerCase().indexOf(q) === 0 ? starts : rest).push(it);
      });
      return starts.concat(rest);
    }
    function render() {
      shown = matches();
      list.textContent = '';
      if (!shown.length) { list.appendChild(el('li', { class: 'combo-empty', text: opts.items().length ? 'No match' : 'All options selected' })); return; }
      if (hi >= shown.length) hi = shown.length - 1;
      if (hi < 0) hi = 0;
      shown.forEach(function (it, i) {
        const li = el('li', { role: 'option', class: 'combo-opt' + (i === hi ? ' hi' : '') },
          [el('span', { text: it.label }), it.meta ? el('span', { class: 'meta', text: it.meta }) : null]);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choose(it); });
        list.appendChild(li);
      });
      const h = list.children[hi];
      if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' });
    }
    function open() { isOpen = true; list.hidden = false; input.setAttribute('aria-expanded', 'true'); hi = 0; render(); }
    function close() { isOpen = false; list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.value = ''; }
    function choose(it) { opts.onAdd(it); input.value = ''; hi = 0; refresh(); input.focus(); }
    function refresh() { renderChips(); if (isOpen) render(); }

    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    box.addEventListener('mousedown', function (e) { if (e.target !== input) { e.preventDefault(); input.focus(); } });
    input.addEventListener('focus', open);
    input.addEventListener('click', function () { if (!isOpen) open(); });
    input.addEventListener('input', function () { if (!isOpen) open(); hi = 0; render(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!isOpen) open(); else { hi = Math.min(shown.length - 1, hi + 1); render(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (!isOpen) open(); else { hi = Math.max(0, hi - 1); render(); } }
      else if (e.key === 'Enter') { if (isOpen && shown[hi]) { e.preventDefault(); choose(shown[hi]); } }
      else if (e.key === 'Escape') { close(); }
      else if (e.key === 'Backspace' && !input.value) {
        const c = opts.chips();
        if (c.length && opts.onRemove(c[c.length - 1].key) !== false) refresh();
      }
    });
    input.addEventListener('blur', close);
    renderChips();
    return { el: wrap, refresh: refresh, input: input };
  }

  // input id -> [state group, key]
  const BIND = {
    channel: ['case', 'channel'], caseNo: ['case', 'no'], agent: ['case', 'agent'],
    contactName: ['customer', 'name'], contactNumber: ['customer', 'phone'], altNumber: ['customer', 'alt'],
    email: ['customer', 'email'], address: ['customer', 'address'],
    serial: ['machine', 'serial'], mtm: ['machine', 'mtm'], model: ['machine', 'model'],
    warranty: ['machine', 'warranty'],
  };

  function init() {
    let model = [];
    let links = [];
    let notices = [];
    let files = [];
    let filesRender = function () {};
    let noticesRender = function () {};
    let linksRender = function () {};
    // built-in copy of the Templates / Symptom names / Links sheets (extra-data.js)
    if (root.PD_EXTRA) {
      setNoteTemplates(root.PD_EXTRA.notes); setEmailTemplates(root.PD_EXTRA.emails);
      setNames(root.PD_EXTRA.names); links = linkRows(root.PD_EXTRA.links); notices = noticeRows(root.PD_EXTRA.notices); files = fileRows(root.PD_EXTRA.files);
    }
    let guide = Array.isArray(root.PD_GUIDE) ? buildGuide(root.PD_GUIDE) : {};   // e-mail content (Guide sheet)
    let lastNote = '';          // the note as last generated; hand edits are merged with each new version
    let problemDirty = false;   // the problem description was typed by hand: stop filling it from the symptoms
    const state = freshState();

    function freshState() {
      return {
        case: { channel: '', no: '', agent: '', time: '' },
        customer: { name: '', phone: '', alt: '', email: '', address: '', phonetic: true },
        noteType: '',
        machine: { serial: '', mtm: '', model: '', warranty: '' },
        addr: { province: '', district: '', sub: '', zip: '' },
        problem: '',
        slots: [],     // one slot per symptom: {idx: index in model or -1, results}
      };
    }
    function hasResults(slot) {
      return Object.keys(slot.results).some(function (k) {
        const r = slot.results[k];
        return r.result || (r.text && r.text.trim());
      });
    }

    /* --- messages --- */
    function showError(msg) { const b = $('errorBox'); b.textContent = msg; b.hidden = false; }
    function clearError() { $('errorBox').hidden = true; }
    function setStatus(msg) { $('dataStatus').textContent = msg; }

    /* --- case note --- */
    function noteState() {
      return Object.assign({}, state, {
        guide: guide,
        symptoms: state.slots.map(function (sl) { return { symptom: model[sl.idx] || null, results: sl.results }; }),
      });
    }
    function updateNote() {
      const box = $('note');
      const gen = buildNote(noteState());
      box.value = mergeNote(lastNote, box.value, gen);   // keeps what was typed in the note and still adds new data
      lastNote = gen;
    }
    $('regenNote').addEventListener('click', function () { $('note').value = ''; lastNote = ''; updateNote(); });
    function fillNoteTypes() {
      const sel = $('noteType'), keep = state.noteType;
      sel.textContent = '';
      noteNames().forEach(function (n) { sel.appendChild(el('option', { value: n, text: n })); });
      if (noteNames().indexOf(keep) >= 0) sel.value = keep; else { sel.selectedIndex = 0; state.noteType = sel.value; }
    }
    fillNoteTypes();
    $('noteType').addEventListener('change', function () {
      const edited = $('note').value !== lastNote;
      if (edited && !confirm('Changing the note type rebuilds the note and removes your edits. Continue?')) {
        $('noteType').value = state.noteType;
        return;
      }
      state.noteType = $('noteType').value;
      $('note').value = '';
      lastNote = '';
      updateNote();
    });
    $('emailPhonetic').addEventListener('change', function () {
      state.customer.phonetic = $('emailPhonetic').checked;
      updateNote();
    });
    /* --- optional log file: every Copy also appends the note to a text file the agent picked (Chrome / Edge) ---
     * The browser asks the agent to choose the file once; the page can never open any other path.
     * Only the file handle is remembered (IndexedDB), never the note text. */
    const LOG_SEP = '\r\n' + '='.repeat(60) + '\r\n';
    let logHandle = null, lastLogged = '';
    const logOk = typeof window.showOpenFilePicker === 'function';

    function idb(mode, fn) {
      return new Promise(function (resolve, reject) {
        const open = indexedDB.open('pd-troubleshooter', 1);
        open.onupgradeneeded = function () { open.result.createObjectStore('kv'); };
        open.onerror = function () { reject(open.error); };
        open.onsuccess = function () {
          try {
            const tx = open.result.transaction('kv', mode);
            const req = fn(tx.objectStore('kv'));
            tx.oncomplete = function () { resolve(req && req.result); };
            tx.onerror = function () { reject(tx.error); };
          } catch (e) { reject(e); }
        };
      });
    }
    function logStatus(msg) { $('logStatus').textContent = msg; }
    function paintLog() {
      $('logStop').hidden = !logHandle;
      $('logChoose').textContent = logHandle ? 'Change log file' : 'Choose log file';
      logStatus(logHandle ? 'Log file: ' + logHandle.name + ' (each Copy adds the note to the end of this file)'
                          : 'Log file: not set (optional)');
    }
    async function logPermission(ask) {
      const opt = { mode: 'readwrite' };
      if ((await logHandle.queryPermission(opt)) === 'granted') return true;
      return ask && (await logHandle.requestPermission(opt)) === 'granted';
    }
    async function appendLog(text) {
      const file = await logHandle.getFile();
      const w = await logHandle.createWritable({ keepExistingData: true });
      await w.seek(file.size);
      await w.write((file.size ? LOG_SEP : '') + text.replace(/\r?\n/g, '\r\n') + '\r\n');
      await w.close();
    }

    if (logOk) {
      try {
        idb('readonly', function (s) { return s.get('logHandle'); }).then(function (h) {
          if (h) { logHandle = h; paintLog(); }
        }).catch(function () { /* no saved handle */ });
      } catch (e) { /* IndexedDB not available */ }
      $('logChoose').addEventListener('click', async function () {
        try {
          const picked = await window.showOpenFilePicker({
            multiple: false, startInDirectory: 'downloads',
            types: [{ description: 'Text file', accept: { 'text/plain': ['.txt', '.log'] } }],
          });
          logHandle = picked[0];
          lastLogged = '';
          if (!(await logPermission(true))) { logHandle = null; logStatus('Log file: write permission was not given'); return; }
          try { idb('readwrite', function (s) { return s.put(logHandle, 'logHandle'); }).catch(function () { /* not remembered */ }); } catch (e) { /* not remembered */ }
          paintLog();
        } catch (e) { /* the picker was cancelled */ }
      });
      $('logStop').addEventListener('click', function () {
        logHandle = null;
        try { idb('readwrite', function (s) { return s.delete('logHandle'); }).catch(function () {}); } catch (e) { /* ignore */ }
        paintLog();
      });
      paintLog();
    } else {
      $('logChoose').hidden = true;
      logStatus('Log file: needs Chrome or Edge');
    }

    $('copyNote').addEventListener('click', async function () {
      const b = $('copyNote');
      const text = $('note').value;
      const perm = logHandle ? logPermission(true) : null;        // asked right away, while the click is still fresh
      let copied = true;
      try { await copyRich(text); } catch (e) { copied = false; }
      let msg = copied ? 'Copied' : 'Copy failed';
      if (logHandle) {
        try {
          if (text === lastLogged) msg += ' (already in log)';
          else if (await perm) { await appendLog(text); lastLogged = text; msg += ' + logged'; }
          else msg += ' (log: no permission)';
        } catch (e) { msg += ' (log failed)'; logStatus('Log file: could not write (' + (e && e.name || 'error') + ')'); }
      }
      flash(b, msg);
    });

    /* --- case title: time stamp, agent name (kept between calls; it is not customer data) --- */
    function stampText() {
      const d = new Date(), h = d.getHours();
      const mm = ('0' + d.getMinutes()).slice(-2);
      return ((h % 12) || 12) + ':' + mm + ' ' + (h < 12 ? 'AM' : 'PM') + ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
    }
    $('stampBtn').addEventListener('click', function () {
      state.case.time = stampText();
      $('stampTime').value = state.case.time;
      updateNote();
    });
    try {
      const saved = localStorage.getItem('pd-agent-name');
      if (saved) { $('agent').value = saved; state.case.agent = saved; }
    } catch (e) { /* storage not available: the name is simply not remembered */ }
    $('agent').addEventListener('input', function () {
      try { localStorage.setItem('pd-agent-name', $('agent').value); } catch (e) { /* ignore */ }
    });


    /* --- e-mail draft: pop-up, Thai / English, editable, with Copy --- */
    const mail = { lang: 'th', name: '', pick: {}, draft: {} };   // draft['lang|template'] = {subject, body}; missing = not generated yet
    const mailKey = function () { return mail.lang + '|' + mail.name; };
    function mailTpls() {          // fill the template list for the chosen language
      const names = emailNames(mail.lang), sel = $('mailTpl');
      if (names.indexOf(mail.name) < 0) mail.name = names[0] || '';
      sel.textContent = '';
      names.forEach(function (n) { sel.appendChild(el('option', { value: n, text: n })); });
      sel.value = mail.name;
    }
    function mailFill(force) {
      const l = mail.lang;
      mailTpls();
      const key = mailKey();
      // The draft follows the case: whatever the agent did not edit is rebuilt from the current symptoms and
      // fields, the agent's own edits are kept (same 3-way merge as the Case note). `base` = last generated text.
      const gen = buildEmail(noteState(), l, undefined, mail.name), d = mail.draft[key];
      if (force || !d) mail.draft[key] = { subject: gen.subject, body: gen.body, base: gen };
      else {
        const b = d.base || gen;
        mail.draft[key] = {
          subject: d.subject === b.subject ? gen.subject : d.subject,
          body: mergeNote(b.body, d.body, gen.body), base: gen,
        };
      }
      $('mailSubject').value = mail.draft[key].subject;
      $('mailBody').value = mail.draft[key].body;
      ['th', 'en'].forEach(function (x) {
        $('mail_' + x).classList.toggle('sel', x === l);
        $('mail_' + x).setAttribute('aria-pressed', x === l ? 'true' : 'false');
      });
    }
    function mailSave() {
      const k = mailKey(), d = mail.draft[k];
      mail.draft[k] = { subject: $('mailSubject').value, body: $('mailBody').value, base: d ? d.base : null };
    }
    function mailOpen() { $('emailModal').hidden = false; mailFill(false); $('mailBody').focus(); }
    function mailClose() { $('emailModal').hidden = true; mailSave(); }
    $('emailBtn').addEventListener('click', mailOpen);
    $('mailClose').addEventListener('click', mailClose);
    $('emailModal').addEventListener('mousedown', function (e) { if (e.target === $('emailModal')) mailClose(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('emailModal').hidden) mailClose(); });
    ['th', 'en'].forEach(function (l) {
      $('mail_' + l).addEventListener('click', function () { mailSave(); mail.pick[mail.lang] = mail.name; mail.lang = l; mail.name = mail.pick[l] || mail.name; mailFill(false); });
    });
    $('mailTpl').addEventListener('change', function () {
      const next = $('mailTpl').value;
      mailSave(); mail.name = next; mailFill(false);
    });
    $('mailRegen').addEventListener('click', function () {
      if (confirm('Rebuild this e-mail from the current case data? Your edits to it will be lost.')) mailFill(true);
    });
    $('mailCopy').addEventListener('click', function () {
      const b = $('mailCopy');
      copyRich($('mailBody').value).then(function () { flash(b, 'Copied'); }, function () { flash(b, 'Copy failed'); });
    });
    $('mailCopySubject').addEventListener('click', function () {
      const b = $('mailCopySubject');
      copyText($('mailSubject').value).then(function () { flash(b, 'Copied'); }, function () { flash(b, 'Copy failed'); });
    });

    /* --- customer / machine fields --- */
    Object.keys(BIND).forEach(function (id) {
      const target = BIND[id];
      const input = $(id);
      if (!input) return;
      const handler = function () { state[target[0]][target[1]] = input.value; updateNote(); };
      input.addEventListener('input', handler);
      input.addEventListener('change', handler);
    });

    /* --- address: pick the subdistrict first; district and province follow (type to search), postcode --- */
    const ADDR = Array.isArray(root.TH_ADDRESS) ? root.TH_ADDRESS : [];
    let collator;
    try { collator = new Intl.Collator('en'); } catch (e) { collator = { compare: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; } }; }
    const provinces = ADDR.slice().sort(function (a, b) { return collator.compare(a.n, b.n); });
    const DISTS = [], SUBS = [];
    provinces.forEach(function (p, pi) {
      p.d.forEach(function (d) {
        const di = DISTS.length;
        DISTS.push({ n: d.n, t: d.t || '', pi: pi, zips: Array.from(new Set(d.s.map(function (x) { return x[1]; }))).sort() });
        d.s.forEach(function (x) { SUBS.push({ n: x[0], zip: x[1], t: x[2] || '', di: di, pi: pi }); });
      });
    });
    SUBS.forEach(function (s, i) { s.id = i; });
    const SUBS_SORTED = SUBS.slice().sort(function (x, y) { return collator.compare(x.n, y.n) || x.id - y.id; });
    const DISTS_SORTED = DISTS.map(function (d, i) { return i; }).sort(function (x, y) { return collator.compare(DISTS[x].n, DISTS[y].n) || x - y; });
    const cur = { pi: -1, di: -1, si: -1 };

    // entries with the same English name get the postcode (then #n) added so they can be told apart
    function labelled(list, nameOf, hintOf, metaOf, hayOf, idOf, thOf) {
      const seen = {}, used = {};
      list.forEach(function (x) { seen[nameOf(x)] = (seen[nameOf(x)] || 0) + 1; });
      return list.map(function (x) {
        const n = nameOf(x);
        const l = seen[n] > 1 ? n + ' (' + hintOf(x) + ')' : n;
        used[l] = (used[l] || 0) + 1;
        const th = thOf ? thOf(x) : '';
        return { label: used[l] > 1 ? l + ' #' + used[l] : l, value: idOf(x), hay: hayOf(x) + (th ? ' ' + th : ''),
          meta: (th ? th + (metaOf(x) ? ' · ' : '') : '') + metaOf(x), th: th };
      });
    }
    function subItems() {
      let list = SUBS_SORTED;
      if (cur.di >= 0) list = list.filter(function (s) { return s.di === cur.di; });
      else if (cur.pi >= 0) list = list.filter(function (s) { return s.pi === cur.pi; });
      const showWhere = cur.di < 0;
      return labelled(list, function (s) { return s.n; }, function (s) { return s.zip; },
        function (s) { return showWhere ? DISTS[s.di].n + ', ' + provinces[s.pi].n : s.zip; },
        function (s) { return s.n + ' ' + DISTS[s.di].n + ' ' + provinces[s.pi].n + ' ' + s.t + ' ' + DISTS[s.di].t + ' ' + provinces[s.pi].t; },
        function (s) { return s.id; }, function (s) { return s.t; });
    }
    function distItems() {
      let ids = DISTS_SORTED;
      if (cur.pi >= 0) ids = ids.filter(function (i) { return DISTS[i].pi === cur.pi; });
      return labelled(ids, function (i) { return DISTS[i].n; }, function (i) { return DISTS[i].zips[0]; },
        function (i) { return cur.pi < 0 ? provinces[DISTS[i].pi].n : ''; },
        function (i) { return DISTS[i].n + ' ' + provinces[DISTS[i].pi].n + ' ' + DISTS[i].t + ' ' + provinces[DISTS[i].pi].t; },
        function (i) { return i; }, function (i) { return DISTS[i].t; });
    }
    const provItems = provinces.map(function (p, i) {
      const th = p.t || '';
      return { label: p.n, value: i, th: th, hay: th + (p.n === 'Bangkok' ? ' กทม กรุงเทพ' : ''), meta: th };
    });

    function setAddrLabels(bkk) {
      $('districtLabel').textContent = bkk === null ? 'District' : bkk ? 'District (Khet)' : 'District (Amphoe)';
      $('subdistrictLabel').textContent = bkk === null ? 'Subdistrict' : bkk ? 'Subdistrict (Khwaeng)' : 'Subdistrict (Tambon)';
    }
    function fillZips(zips) {
      const zsel = $('postcode');
      zsel.textContent = '';
      zsel.appendChild(el('option', { value: '', text: '–' }));
      zips.forEach(function (z) { zsel.appendChild(el('option', { value: z, text: z })); });
      zsel.disabled = !zips.length;
      state.addr.zip = '';
      if (zips.length === 1) { zsel.value = zips[0]; state.addr.zip = zips[0]; }
    }
    // show cur.* in the three boxes, the postcode list and the case note
    function paintAddr() {
      const p = cur.pi >= 0 ? provinces[cur.pi] : null, d = cur.di >= 0 ? DISTS[cur.di] : null, s = cur.si >= 0 ? SUBS[cur.si] : null;
      provCombo.set(p ? { label: p.n, value: cur.pi } : null);
      distCombo.set(d ? { label: d.n, value: cur.di } : null);
      subCombo.set(s ? { label: s.n, value: cur.si } : null);
      state.addr = { province: p ? p.n : '', district: d ? d.n : '', sub: s ? s.n : '', zip: '' };
      fillZips(s ? [s.zip] : d ? d.zips : []);
      setAddrLabels(p ? p.n === 'Bangkok' : null);
      updateNote();
    }

    const subCombo = combobox({
      placeholder: 'Type to search',
      items: subItems,
      onSelect: function (it) {
        if (!it) { cur.si = -1; }
        else { const s = SUBS[it.value]; cur.si = s.id; cur.di = s.di; cur.pi = s.pi; }
        paintAddr();
      },
    });
    const distCombo = combobox({
      placeholder: 'Type to search',
      items: distItems,
      onSelect: function (it) {
        if (!it) { cur.di = -1; cur.si = -1; }
        else {
          cur.di = it.value; cur.pi = DISTS[it.value].pi;
          if (cur.si >= 0 && SUBS[cur.si].di !== cur.di) cur.si = -1;
        }
        paintAddr();
      },
    });
    const provCombo = combobox({
      placeholder: 'Type to search',
      items: function () { return provItems; },
      onSelect: function (it) {
        const pi = it ? it.value : -1;
        if (pi !== cur.pi) { cur.di = -1; cur.si = -1; }
        cur.pi = pi;
        paintAddr();
      },
    });
    $('subdistrictCombo').appendChild(subCombo.el);
    $('districtCombo').appendChild(distCombo.el);
    $('provinceCombo').appendChild(provCombo.el);

    $('postcode').addEventListener('change', function () {
      state.addr.zip = $('postcode').value;
      updateNote();
    });

    function resetAddress() {
      cur.pi = cur.di = cur.si = -1;
      state.addr = { province: '', district: '', sub: '', zip: '' };
      [provCombo, distCombo, subCombo].forEach(function (c) { c.reset(!provinces.length); });
      fillZips([]);
      setAddrLabels(null);
      $('addrHint').hidden = provinces.length > 0;
    }

    /* --- problem description (filled from the symptoms until typed by hand) --- */
    function syncProblem() {
      if (problemDirty) return;
      state.problem = state.slots.filter(function (sl) { return model[sl.idx]; })
        .map(function (sl) { return model[sl.idx].title; }).join(', ');
      $('problem').value = state.problem;
    }
    $('problem').addEventListener('input', function () {
      state.problem = $('problem').value;
      problemDirty = state.problem.trim() !== '';
      updateNote();
    });

    /* --- symptoms: one multi-select box, each chosen symptom is a chip --- */
    function symptomItems() {
      const used = {};
      state.slots.forEach(function (sl) { used[sl.idx] = true; });
      const out = [];
      model.forEach(function (sym, i) {
        if (!used[i]) out.push({ label: sym.title, hay: sym.name, meta: sym.steps.length + ' steps', value: i });
      });
      return out;
    }

    const symBox = tagbox({
      placeholder: 'Select or search options',
      items: symptomItems,
      chips: function () {
        return state.slots.filter(function (sl) { return model[sl.idx]; })
          .map(function (sl) { return { label: model[sl.idx].title, key: sl.idx }; });
      },
      onAdd: function (it) {
        state.slots.push({ idx: it.value, results: {} });
        syncProblem();
        renderSteps();
        updateNote();
      },
      onRemove: function (key) {
        const slot = state.slots.find(function (sl) { return sl.idx === key; });
        if (!slot) return;
        if (hasResults(slot) && !confirm('Remove this symptom and its step results?')) return false;
        state.slots.splice(state.slots.indexOf(slot), 1);
        syncProblem();
        renderSteps();
        updateNote();
      },
    });
    $('symptomBox').appendChild(symBox.el);

    /* --- steps: one section per chosen symptom --- */
    function renderSteps() {
      const box = $('symptomSections');
      box.textContent = '';
      let k = 0;
      state.slots.forEach(function (slot) {
        const sym = model[slot.idx];
        if (!sym) return;
        k++;
        box.appendChild(renderSection(slot, sym, k));
      });
      $('stepsHint').hidden = k > 0;
    }

    function renderSection(slot, sym, k) {
      const sec = el('div', { class: 'sym-section' });
      sec.appendChild(el('h3', { class: 'sym-head' }, [
        el('span', { text: 'Symptom ' + k + ': ' + sym.title }),
        el('span', { class: 'count', text: sym.steps.length + ' steps' }),
      ]));
      const resolved = el('div', { class: 'resolved', hidden: '' });
      sec.appendChild(resolved);
      const ol = el('ol', { class: 'steps' });
      sec.appendChild(ol);

      const resultFor = function (i) { return slot.results[i] || (slot.results[i] = { result: '', text: '' }); };
      const paintResolved = function () {
        let hit = -1;
        sym.steps.some(function (st, i) {
          const r = slot.results[i];
          if (r && r.result === 'fixed' && (st.type === 'action' || st.type === 'command')) { hit = i; return true; }
          return false;
        });
        if (hit < 0) { resolved.hidden = true; return; }
        resolved.textContent = '✔ Works fine after step ' + (sym.steps[hit].no || hit + 1) + ': ' + sym.steps[hit].title;
        resolved.hidden = false;
      };

      sym.steps.forEach(function (st, i) {
        if (st.type === 'note') {
          ol.appendChild(el('li', { class: 'step note' }, [el('div', { class: 'title', text: '⚠ ' + st.title })]));
          return;
        }
        const li = el('li', { class: 'step' + (st.type === 'input' ? ' input' : '') });
        li.appendChild(el('div', { class: 'num', text: String(st.no || i + 1) }));

        // one line: step text and result buttons (the value to fill in, for "input" steps)
        const line = el('div', { class: 'line' });
        line.appendChild(el('div', { class: 'title', text: st.title }));

        const remark = el('input', {
          class: 'remark', autocomplete: 'off',
          placeholder: st.type === 'input' ? 'Enter value' : 'Note (optional)',
        });
        const prev = slot.results[i];
        if (prev) remark.value = prev.text || '';
        remark.addEventListener('input', function () { resultFor(i).text = remark.value; updateNote(); });

        const paint = function () {
          const r = slot.results[i] || { result: '' };
          li.classList.toggle('done-ok', r.result === 'fixed');
          li.classList.toggle('done-bad', r.result === 'persist');
        };

        if (st.type !== 'input') {
          const set = choicesFor(st.type);
          const wrap = el('div', { class: 'choices', role: 'group', 'aria-label': 'Result' });
          const buttons = set.map(function (c) {
            const b = el('button', { type: 'button', class: 'choice', text: c[1] });
            b.addEventListener('click', function () {
              const r = resultFor(i);
              r.result = r.result === c[0] ? '' : c[0];
              buttons.forEach(function (bb, j) {
                const on = r.result === set[j][0];
                bb.classList.toggle('sel', on);
                bb.classList.toggle('good', on && set[j][2] === 'good');
                bb.classList.toggle('bad', on && set[j][2] === 'bad');
              });
              paint();
              paintResolved();
              updateNote();
            });
            return b;
          });
          buttons.forEach(function (b, j) {
            if (prev && prev.result === set[j][0]) {
              b.classList.add('sel');
              if (set[j][2]) b.classList.add(set[j][2]);
            }
            wrap.appendChild(b);
          });
          line.appendChild(wrap);
        }

        // below the line: remark (shown by "+ Note"), how-to text and commands
        const extra = el('div', { class: 'extra' });
        if (st.type === 'input') {
          line.appendChild(remark);
        } else {
          const noteBtn = el('button', { type: 'button', class: 'notebtn', text: '+ Note' });
          remark.hidden = !(prev && prev.text);
          noteBtn.addEventListener('click', function () { remark.hidden = !remark.hidden; if (!remark.hidden) remark.focus(); });
          line.appendChild(noteBtn);
          extra.appendChild(remark);
        }
        li.appendChild(line);
        if (st.note) extra.appendChild(el('div', { class: 'how', text: polish(st.note) }));
        if (st.detail.length) {
          const code = el('div', { class: 'code', text: st.detail.join('\n') });
          const cp = el('button', { type: 'button', text: 'Copy' });
          cp.addEventListener('click', function () {
            copyText(st.detail.join('\n')).then(function () { flash(cp, 'Copied'); }, function () { flash(cp, 'Failed'); });
          });
          code.appendChild(cp);
          extra.appendChild(code);
        }
        if (extra.childNodes.length) li.appendChild(extra);
        paint();
        ol.appendChild(li);
      });
      paintResolved();
      return sec;
    }

    $('resetSteps').addEventListener('click', function () {
      state.slots.forEach(function (sl) { sl.results = {}; });
      renderSteps();
      updateNote();
    });

    /* --- links --- */
    linksRender = function () {
      const q = $('linksSearch').value.trim().toLowerCase();
      const box = $('linksList');
      box.textContent = '';
      let last = null, shown = 0;
      links.forEach(function (l) {
        if (q && (l.cat + ' ' + l.title + ' ' + l.note + ' ' + l.url).toLowerCase().indexOf(q) < 0) return;
        if (l.cat !== last) { box.appendChild(el('h3', { text: l.cat })); last = l.cat; }
        const a = el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.title });
        const cp = el('button', { type: 'button', class: 'btn ghost small', text: 'Copy' });
        cp.addEventListener('click', function () { copyText(l.url).then(function () { flash(cp, 'Copied'); }, function () { flash(cp, 'Failed'); }); });
        box.appendChild(el('div', { class: 'link-row' }, [a, el('span', { class: 'muted', text: l.note }), cp]));
        shown++;
      });
      if (!shown) box.appendChild(el('p', { class: 'muted', text: links.length ? 'No match.' : 'No links yet. Add them in the sheet “Links” of troubleshooting.xlsx.' }));
    };
    function linksOpen() { $('linksModal').hidden = false; linksRender(); $('linksSearch').focus(); }
    function linksClose() { $('linksModal').hidden = true; }
    $('linksBtn').addEventListener('click', linksOpen);
    $('linksClose').addEventListener('click', linksClose);
    $('linksSearch').addEventListener('input', linksRender);
    $('linksModal').addEventListener('mousedown', function (e) { if (e.target === $('linksModal')) linksClose(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('linksModal').hidden) linksClose(); });

    /* --- notices: headings that open to show the text; Copy copies the text --- */
    noticesRender = function () {
      const q = $('noticesSearch').value.trim().toLowerCase();
      const box = $('noticesList');
      box.textContent = '';
      let last = null, shown = 0;
      notices.forEach(function (n) {
        if (q && (n.cat + ' ' + n.title + ' ' + n.content).toLowerCase().indexOf(q) < 0) return;
        if (n.cat !== last) { box.appendChild(el('h3', { text: n.cat })); last = n.cat; }
        const d = el('details', { class: 'notice' });
        if (q) d.setAttribute('open', '');
        const cp = el('button', { type: 'button', class: 'btn ghost small', text: 'Copy' });
        cp.addEventListener('click', function (e) {
          e.preventDefault();
          copyText(n.content).then(function () { flash(cp, 'Copied'); }, function () { flash(cp, 'Failed'); });
        });
        d.appendChild(el('summary', {}, [el('span', { text: n.title }), cp]));
        d.appendChild(el('div', { class: 'notice-body', text: n.content }));
        box.appendChild(d);
        shown++;
      });
      if (!shown) box.appendChild(el('p', { class: 'muted', text: notices.length ? 'No match.' : 'No notices yet. Add them in the sheet “Notices” of troubleshooting.xlsx.' }));
    };
    function noticesOpen() { $('noticesModal').hidden = false; noticesRender(); $('noticesSearch').focus(); }
    function noticesClose() { $('noticesModal').hidden = true; }
    $('noticesBtn').addEventListener('click', noticesOpen);
    $('noticesClose').addEventListener('click', noticesClose);
    $('noticesSearch').addEventListener('input', noticesRender);
    $('noticesModal').addEventListener('mousedown', function (e) { if (e.target === $('noticesModal')) noticesClose(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('noticesModal').hidden) noticesClose(); });

    /* --- files: search, tick, download one / selected / all (a ZIP for files stored in the project) --- */
    const filePick = {};
    let fileShown = [];
    function fileSelected() { return files.filter(function (f) { return filePick[f.id]; }); }
    function fileGo(f, quiet) {          // start one download
      if (f.local) {
        const a = el('a', { href: f.href, download: f.name || '' });
        document.body.appendChild(a); a.click(); a.remove();
      } else if (quiet) {                // several at once: hidden frames avoid the pop-up blocker
        const fr = el('iframe', { src: f.href, style: 'display:none' });
        document.body.appendChild(fr);
        setTimeout(function () { fr.remove(); }, 120000);
      } else {
        const a = el('a', { href: f.href, target: '_blank', rel: 'noopener noreferrer' });
        document.body.appendChild(a); a.click(); a.remove();
      }
    }
    function fileMany(list) {
      if (!list.length) return;
      if (list.length === 1) { fileGo(list[0], false); return; }
      list.forEach(function (f, i) { setTimeout(function () { fileGo(f, true); }, i * 800); });
    }
    function fileZip(list, btn) {
      if (typeof JSZip === 'undefined') { flash(btn, 'ZIP library missing'); return; }
      const zip = new JSZip(), used = {};
      btn.disabled = true;
      Promise.all(list.map(function (f) {
        return fetch(f.href).then(function (res) {
          if (!res.ok) throw new Error(f.title + ': HTTP ' + res.status);
          return res.blob();
        }).then(function (b) {
          let n = f.name || f.title; used[n] = (used[n] || 0) + 1;
          if (used[n] > 1) n = n.replace(/(\.[^.]*)?$/, ' (' + used[n] + ')$1');
          zip.file(n, b);
        });
      })).then(function () { return zip.generateAsync({ type: 'blob' }); }).then(function (blob) {
        const a = el('a', { href: URL.createObjectURL(blob), download: 'files.zip' });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
        flash(btn, 'Done');
      }).catch(function (err) { flash(btn, 'Failed'); showError('ZIP failed: ' + err.message); })
        .then(function () { btn.disabled = false; });
    }
    filesRender = function () {
      if (!$('filesSearch')) return;
      const q = $('filesSearch').value.trim().toLowerCase();
      const box = $('filesList');
      box.textContent = '';
      fileShown = files.filter(function (f) { return !q || (f.cat + ' ' + f.title + ' ' + f.note + ' ' + f.kind).toLowerCase().indexOf(q) >= 0; });
      let last = null;
      fileShown.forEach(function (f) {
        if (f.cat !== last) { box.appendChild(el('h3', { text: f.cat })); last = f.cat; }
        const cb = el('input', { type: 'checkbox', 'aria-label': 'Select ' + f.title });
        cb.checked = !!filePick[f.id];
        cb.addEventListener('change', function () { filePick[f.id] = cb.checked; filesCount(); });
        const dl = el('button', { type: 'button', class: 'btn ghost small', text: 'Download' });
        dl.addEventListener('click', function () { fileGo(f, false); });
        box.appendChild(el('div', { class: 'link-row' }, [cb, el('span', { text: f.icon, title: f.kind }),
          el('strong', { text: f.title }), el('span', { class: 'muted', text: f.note }), dl]));
      });
      if (!fileShown.length) box.appendChild(el('p', { class: 'muted', text: files.length ? 'No match.' : 'No files yet. Add them in the sheet “Files” (Category | Title | File | Type | Note).' }));
      filesCount();
    };
    function filesCount() {
      const sel = fileSelected();
      $('filesDl').textContent = 'Download selected (' + sel.length + ')';
      $('filesDl').disabled = !sel.length;
      $('filesZip').hidden = !(sel.length > 1 && sel.every(function (f) { return f.local; }));
    }
    if ($('filesBtn') && $('filesModal') && $('filesSearch')) {   // older index.html has no Files button
    $('filesAll').addEventListener('click', function () { fileShown.forEach(function (f) { filePick[f.id] = true; }); filesRender(); });
    $('filesNone').addEventListener('click', function () { Object.keys(filePick).forEach(function (k) { delete filePick[k]; }); filesRender(); });
    $('filesDl').addEventListener('click', function () { fileMany(fileSelected()); });
    $('filesDlAll').addEventListener('click', function () { fileMany(fileShown); });
    $('filesZip').addEventListener('click', function () { fileZip(fileSelected(), $('filesZip')); });
    function filesOpen() { $('filesModal').hidden = false; filesRender(); $('filesSearch').focus(); }
    function filesClose() { $('filesModal').hidden = true; }
    $('filesBtn').addEventListener('click', filesOpen);
    $('filesClose').addEventListener('click', filesClose);
    $('filesSearch').addEventListener('input', filesRender);
    $('filesModal').addEventListener('mousedown', function (e) { if (e.target === $('filesModal')) filesClose(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('filesModal').hidden) filesClose(); });
    }

    /* --- database --- */
    function applyModel(m, label) {
      if (!m.length) {
        throw new Error('No symptoms found. The sheet "Steps" needs the columns: Symptom, Step No, Step, Type, Detail, Note.');
      }
      model = m;
      state.slots = [];
      clearError();
      setStatus(model.length + ' symptoms · ' + label + ' · ' + VERSION);
      symBox.refresh();
      renderSteps();
      syncProblem();
      updateNote();
    }

    // get(name) -> array of row objects, or null when that sheet does not exist
    function applySheets(get, label) {
      const X = root.PD_EXTRA || {};
      const missing = [], warn = [];
      const sheet = function (n) { const r = get(n); if (!r) missing.push(n); return r; };
      const steps = get('Steps');
      if (!steps) throw new Error('The sheet "Steps" is missing.');
      setNoteTemplates(sheet('Note templates') || X.notes);
      setEmailTemplates(sheet('Email templates') || X.emails);
      fillNoteTypes();
      mail.draft = {};
      setNames(sheet('Symptom names') || X.names);
      links = linkRows(sheet('Links') || X.links);
      notices = noticeRows(sheet('Notices') || X.notices);
      linksRender();
      noticesRender();
      files = fileRows(sheet('Files') || X.files);
      filesRender();
      const g = sheet('Guide');
      if (g) {
        guide = buildGuide(g);
      }
      guide = addFullText(guide, sheet('Guide_FullText'));
      let note = label;
      const lost = missing.filter(function (n) { return ['Files', 'Links', 'Notices'].indexOf(n) < 0; });   // those three tabs are optional
      if (/google/i.test(label) && lost.length) note += ' · not read, built-in used: ' + lost.join(', ');
      if (warn.length) note += ' · ⚠ ' + warn.join('; ');
      applyModel(buildModel(steps), note);
    }

    function applyBuffer(buf, label) {
      if (typeof XLSX === 'undefined') {
        throw new Error('The Excel reader (SheetJS) did not load (blocked network or offline).');
      }
      const wb = XLSX.read(buf, { type: 'array' });
      applySheets(function (n) {
        const ws = n === 'Steps' ? (wb.Sheets.Steps || wb.Sheets[wb.SheetNames[0]]) : wb.Sheets[n];
        return ws ? XLSX.utils.sheet_to_json(ws, { defval: '' }) : null;
      }, label);
    }

    function fetchOk(url) {
      return fetch(url, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error(url + ' → HTTP ' + res.status);
        return res.arrayBuffer();
      });
    }

    /* --- Google Sheets (config.js): the whole workbook as .xlsx, or one CSV per sheet --- */
    const SHEET_SIGNATURE = {      // a sheet is accepted only if its header row has these columns
      'Steps': ['symptom', 'step'], 'Guide': ['symptom', 'step no'], 'Note templates': ['name', 'text'],
      'Email templates': ['template', 'language', 'body'], 'Symptom names': ['symptom', 'thai name'],
      'Notices': ['title', 'content'], 'Links': ['url'], 'Guide_FullText': ['symptom', 'symptom (thai)'], 'Files': ['title', 'file'],
    };
    function loadGoogleCsv(id) {
      const names = Object.keys(SHEET_SIGNATURE);
      return Promise.all(names.map(function (n) {
        const url = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/gviz/tq?tqx=out:csv&headers=1&sheet=' + encodeURIComponent(n);
        return fetch(url, { cache: 'no-cache' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (txt) {
          const rows = csvRows(txt);
          const head = rows.length ? Object.keys(rows[0]).map(function (k) { return k.trim().toLowerCase(); }) : [];
          const ok = SHEET_SIGNATURE[n].every(function (c) { return head.indexOf(c) >= 0; });
          return ok ? rows : null;     // Google returns the first sheet when a name does not exist: check the header
        }, function (err) { if (n === 'Steps') throw err; return null; });
      })).then(function (all) {
        const data = {};
        names.forEach(function (n, i) { data[n] = all[i]; });
        return data;
      });
    }
    function sourceList() {
      const cfg = root.PD_CONFIG || {};
      const q = (typeof location !== 'undefined' && location.search) ? new URLSearchParams(location.search) : null;
      const id = (q && q.get('sheet')) || cfg.sheetId || '';
      const list = [];
      if (cfg.xlsxUrl) {
        list.push(function () { return fetchOk(cfg.xlsxUrl).then(function (buf) { applyBuffer(buf, 'Google Sheets'); }); });
      }
      if (id) {
        list.push(function () { return loadGoogleCsv(id).then(function (d) { applySheets(function (n) { return d[n] || null; }, 'Google Sheets'); }); });
      }
      ['troubleshooting.xlsx', 'data/troubleshooting.xlsx'].forEach(function (path) {
        list.push(function () { return fetchOk(path).then(function (buf) { applyBuffer(buf, path); }); });
      });
      return list;
    }

    function loadDefault() {
      setStatus('Loading database…');
      // 1) Google Sheets (config.js), 2) troubleshooting.xlsx in the repo, 3) built-in copy in data.js
      sourceList().reduce(function (chain, load) {
        return chain.catch(function () { return load(); });
      }, Promise.reject())
        .catch(function () {
          if (Array.isArray(root.PD_DATA) && root.PD_DATA.length) {
            applyModel(buildModel(root.PD_DATA), 'built-in data');
            return;
          }
          setStatus('No database loaded · ' + VERSION);
          showError('Could not load the database (data.js and troubleshooting.xlsx are missing). ' +
            'Upload all project files to the same GitHub repo folder, or use “Load Excel…”.');
          symBox.refresh();
        });
    }

    $('fileInput').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      file.arrayBuffer().then(function (buf) { applyBuffer(buf, file.name); })
        .catch(function (err) { showError(err.message); });
      e.target.value = '';
    });

    /* --- new call --- */
    function clearCase() {
      if (!confirm('Clear everything for a new case? (Agent Name stays)')) return;
      Object.keys(BIND).forEach(function (id) { if (id !== 'agent' && $(id)) $(id).value = ''; });   // Agent Name stays
      $('problem').value = '';
      $('stampTime').value = '';
      state.noteType = ''; fillNoteTypes();
      $('emailPhonetic').checked = true;
      const fresh = freshState();
      fresh.case.agent = state.case.agent;
      Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; });
      resetAddress();
      $('note').value = '';
      lastNote = '';
      mail.draft = {};
      problemDirty = false;
      symBox.refresh();
      renderSteps();
      updateNote();
    }
    $('clearAll').addEventListener('click', clearCase);
    $('clearCase').addEventListener('click', clearCase);

    resetAddress();
    symBox.refresh();
    updateNote();
    loadDefault();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
