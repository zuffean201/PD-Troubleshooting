/* PD Troubleshooter
 * - Database: troubleshooting.xlsx (sheet "Steps"), read in the browser with SheetJS; data.js is the built-in copy.
 * - Address lists: address-data.js (built from thai_address.xlsx).
 * - Customer / machine details live only in this page's memory. Nothing is stored or sent anywhere.
 */
(function (root) {
  'use strict';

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
    ['refuse', 'Customer refused', ''], ['monitor', 'Monitor', ''],
  ];
  const CHOICES = {
    action:   ACTION,
    command:  ACTION,
    question: [['yes', 'Yes', ''], ['no', 'No', '']],
    confirm:  [['yes', 'Confirmed', 'good'], ['no', 'Not confirmed', 'bad'], ['ack', 'Customer acknowledged', '']],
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

  // "99/1 Tha Phae Rd., Si Phum Subdistrict, Mueang Chiang Mai District, Chiang Mai 50200"
  function addressText(c, a) {
    const v = function (x) { return (x || '').trim(); };
    a = a || {};
    const parts = [];
    if (v(c.address)) parts.push(v(c.address).replace(/\s*\n\s*/g, ' '));
    if (a.sub) parts.push(a.sub + ' Subdistrict');
    if (a.district) parts.push(a.district + ' District');
    const prov = [a.province, a.zip].filter(Boolean).join(' ');
    if (prov) parts.push(prov);
    return parts.join(', ');
  }

  function buildNote(s, symptom) {
    const v = function (x) { return (x || '').trim(); };
    const c = s.customer, m = s.machine;
    const warranty = [v(m.warranty), v(m.wtype)].filter(Boolean).join(' / ');
    const L = [
      'Customer Name: ' + v(c.name),
      'Contact Number: ' + v(c.phone),
      'Alternative: ' + (v(c.alt) || 'N'),
      'Email: ' + v(c.email),
      'Complete Address: ' + addressText(c, s.addr),
      '',
      'Serial Number: ' + v(m.serial).toUpperCase(),
      'MTM: ' + v(m.mtm).toUpperCase(),
      'Model: ' + v(m.model),
      'Warranty Status (OOW/IW): ' + warranty,
      '',
      'Problem Descripstion: ' + v(s.problem),
      '',
      'Troubleshoot Note:',
    ];
    const steps = [];
    if (symptom) {
      symptom.steps.forEach(function (st, i) {
        if (st.type === 'note') return;
        const r = s.results[i];
        if (!r) return;
        const text = v(r.text);
        const title = polish(st.text, true);
        if (st.type === 'input') {
          if (text) steps.push('- ' + title + ': ' + text);
          return;
        }
        if (!r.result && !text) return;
        const label = r.result ? resultLabel(st.type, r.result) : '';
        let line = '- ' + title;
        if (label) line += (/\?$/.test(title) ? ' ' : ': ') + label;
        if (text) line += ' (' + text + ')';
        steps.push(line);
      });
    }
    return L.concat(steps.length ? steps : ['-']).join('\n');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      buildModel: buildModel, buildNote: buildNote, resultLabel: resultLabel,
      addressText: addressText, polish: polish, CHOICES: CHOICES,
    };
  }
  if (typeof document === 'undefined') return;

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
  function flash(btn, msg) {
    const old = btn.textContent;
    btn.textContent = msg;
    setTimeout(function () { btn.textContent = old; }, 1200);
  }

  // input id -> [state group, key]
  const BIND = {
    contactName: ['customer', 'name'], contactNumber: ['customer', 'phone'], altNumber: ['customer', 'alt'],
    email: ['customer', 'email'], address: ['customer', 'address'],
    serial: ['machine', 'serial'], mtm: ['machine', 'mtm'], model: ['machine', 'model'],
    warranty: ['machine', 'warranty'], warrantyType: ['machine', 'wtype'],
    warrantyStart: ['machine', 'wstart'], warrantyEnd: ['machine', 'wend'],
  };

  function init() {
    let model = [];
    let noteDirty = false;
    const state = freshState();

    function freshState() {
      return {
        customer: { name: '', phone: '', alt: '', email: '', address: '' },
        machine: { serial: '', mtm: '', model: '', warranty: '', wtype: '', wstart: '', wend: '' },
        addr: { province: '', district: '', sub: '', zip: '' },
        problem: '',
        symptomIdx: -1,
        results: {},
      };
    }
    function current() { return model[state.symptomIdx] || null; }
    function hasResults() {
      return Object.keys(state.results).some(function (k) {
        const r = state.results[k];
        return r.result || (r.text && r.text.trim());
      });
    }

    /* --- messages --- */
    function showError(msg) { const b = $('errorBox'); b.textContent = msg; b.hidden = false; }
    function clearError() { $('errorBox').hidden = true; }
    function setStatus(msg) { $('dataStatus').textContent = msg; }

    /* --- case note --- */
    function updateNote() {
      if (!noteDirty) $('note').value = buildNote(state, current());
    }
    $('note').addEventListener('input', function () { noteDirty = true; });
    $('regenNote').addEventListener('click', function () { noteDirty = false; updateNote(); });
    $('copyNote').addEventListener('click', function () {
      const b = $('copyNote');
      copyText($('note').value).then(function () { flash(b, 'Copied'); }, function () { flash(b, 'Copy failed'); });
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

    /* --- address dropdowns (province > district > subdistrict > postcode), English names --- */
    const ADDR = Array.isArray(root.TH_ADDRESS) ? root.TH_ADDRESS : [];
    let collator;
    try { collator = new Intl.Collator('en'); } catch (e) { collator = { compare: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; } }; }
    const provinces = ADDR.slice().sort(function (a, b) { return collator.compare(a.n, b.n); });
    let districts = [], subs = [];

    function fillSelect(sel, labels, disabled) {
      sel.textContent = '';
      sel.appendChild(el('option', { value: '', text: '–' }));
      labels.forEach(function (it, i) { sel.appendChild(el('option', { value: String(i), text: it })); });
      sel.disabled = !!disabled;
    }
    // two entries with the same English name get the postcode (then #n) added so they can be told apart
    function makeLabels(list, nameOf, hintOf) {
      const seen = {};
      list.forEach(function (x) { seen[nameOf(x)] = (seen[nameOf(x)] || 0) + 1; });
      const used = {};
      return list.map(function (x) {
        const n = nameOf(x);
        let l = seen[n] > 1 ? n + ' (' + hintOf(x) + ')' : n;
        used[l] = (used[l] || 0) + 1;
        return used[l] > 1 ? l + ' #' + used[l] : l;
      });
    }
    function setAddrLabels(bkk) {
      $('districtLabel').textContent = bkk === null ? 'District' : bkk ? 'District (Khet)' : 'District (Amphoe)';
      $('subdistrictLabel').textContent = bkk === null ? 'Subdistrict' : bkk ? 'Subdistrict (Khwaeng)' : 'Subdistrict (Tambon)';
    }
  function fillProvinceList() {
      const list = document.getElementById('provinceList');
      if (!list || typeof provinces === 'undefined') return;

      list.innerHTML = provinces
      .map(function (p) {
        return '<option value="' + p.n + '"></option>';
      })
      .join('');
    }
    
    function resetAddress() {
      state.addr = { province: '', district: '', sub: '', zip: '' };
      districts = []; subs = [];
      $('province').value = '';
      fillProvinceList();
      //fillSelect($('province'), provinces.map(function (p) { return p.n; }), !provinces.length);
      fillSelect($('district'), [], true);
      fillSelect($('subdistrict'), [], true);
      fillSelect($('postcode'), [], true);
      setAddrLabels(null);
      $('addrHint').hidden = provinces.length > 0;
    }

    $('province').addEventListener('input', function () {
      const val = this.value.trim();
      const prov = provinces.find(function (p) {
        return p.n.toLowerCase() === val.toLowerCase();
      });

      if (!prov) {
        state.addr = { province: '', district: '', sub: '', zip: '' };
        districts = []; subs = [];
        fillSelect($('district'), [], true);
        fillSelect($('subdistrict'), [], true);
        fillSelect($('postcode'), [], true);
        setAddrLabels(null);
        updateNote();
        return;
      }

      state.addr = { province: prov ? prov.n : '', district: '', sub: '', zip: '' };
      subs = [];
      districts = prov ? prov.d.slice().sort(function (a, b) { return collator.compare(a.n, b.n); }) : [];
      fillSelect($('district'), makeLabels(districts, function (d) { return d.n; }, function (d) { return d.s[0][1]; }), !districts.length);
      fillSelect($('subdistrict'), [], true);
      fillSelect($('postcode'), [], true);
      setAddrLabels(prov ? prov.n === 'Bangkok' : null);
      updateNote();
    });
        
      //const prov = provinces[$('province').value];
      state.addr = { province: prov ? prov.n : '', district: '', sub: '', zip: '' };
      subs = [];
      districts = prov ? prov.d.slice().sort(function (a, b) { return collator.compare(a.n, b.n); }) : [];
      fillSelect($('district'), makeLabels(districts, function (d) { return d.n; }, function (d) { return d.s[0][1]; }), !districts.length);
      fillSelect($('subdistrict'), [], true);
      fillSelect($('postcode'), [], true);
      setAddrLabels(prov ? prov.n === 'Bangkok' : null);
      updateNote();
    });

    $('district').addEventListener('change', function () {
      const d = districts[$('district').value];
      state.addr.district = d ? d.n : '';
      state.addr.sub = ''; state.addr.zip = '';
      subs = d ? d.s.slice().sort(function (a, b) { return collator.compare(a[0], b[0]); }) : [];
      fillSelect($('subdistrict'), makeLabels(subs, function (x) { return x[0]; }, function (x) { return x[1]; }), !subs.length);
      // postcode list = every postcode used in this district (picking a subdistrict fills it in)
      const zips = d ? Array.from(new Set(d.s.map(function (x) { return x[1]; }))).sort() : [];
      const zsel = $('postcode');
      zsel.textContent = '';
      zsel.appendChild(el('option', { value: '', text: '–' }));
      zips.forEach(function (z) { zsel.appendChild(el('option', { value: z, text: z })); });
      zsel.disabled = !zips.length;
      if (zips.length === 1) { zsel.value = zips[0]; state.addr.zip = zips[0]; }
      updateNote();
    });

    $('subdistrict').addEventListener('change', function () {
      const sub = subs[$('subdistrict').value];
      state.addr.sub = sub ? sub[0] : '';
      if (sub) { $('postcode').value = sub[1]; state.addr.zip = sub[1]; }
      updateNote();
    });

    $('postcode').addEventListener('change', function () {
      state.addr.zip = $('postcode').value;
      updateNote();
    });

    $('problem').addEventListener('input', function () { state.problem = $('problem').value; updateNote(); });

    /* --- symptom list --- */
    function renderList() {
      const q = $('symptomSearch').value.trim().toLowerCase();
      const ul = $('symptomList');
      ul.textContent = '';
      let shown = 0;
      model.forEach(function (sym, i) {
        if (q && sym.name.toLowerCase().indexOf(q) < 0 && sym.title.toLowerCase().indexOf(q) < 0) return;
        shown++;
        const li = el('li', {
          role: 'option', tabindex: '0',
          'aria-selected': i === state.symptomIdx ? 'true' : 'false',
          class: i === state.symptomIdx ? 'active' : '',
        }, [el('span', { text: sym.title }), el('span', { class: 'count', text: sym.steps.length + ' steps' })]);
        const pick = function () { selectSymptom(i); };
        li.addEventListener('click', pick);
        li.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
        });
        ul.appendChild(li);
      });
      if (!shown) ul.appendChild(el('li', { class: 'empty', text: model.length ? 'No matching symptom' : 'No database loaded' }));
    }
    $('symptomSearch').addEventListener('input', renderList);

    function selectSymptom(i) {
      if (i === state.symptomIdx) return;
      if (hasResults() && !confirm('Changing the symptom clears the step results. Continue?')) return;
      state.symptomIdx = i;
      state.results = {};
      state.problem = model[i].title;
      $('problem').value = state.problem;
      renderList();
      renderSteps();
      updateNote();
    }

    /* --- steps --- */
    function resultFor(i) {
      return state.results[i] || (state.results[i] = { result: '', text: '' });
    }

    function updateResolved() {
      const box = $('resolved');
      const sym = current();
      let hit = -1;
      if (sym) {
        sym.steps.some(function (st, i) {
          const r = state.results[i];
          if (r && r.result === 'fixed' && (st.type === 'action' || st.type === 'command')) { hit = i; return true; }
          return false;
        });
      }
      if (hit < 0) { box.hidden = true; return; }
      box.textContent = '✔ Works fine after step ' + (sym.steps[hit].no || hit + 1) + ': ' + sym.steps[hit].title;
      box.hidden = false;
    }

    function renderSteps() {
      const ol = $('steps');
      ol.textContent = '';
      const sym = current();
      $('stepsHint').hidden = !!sym;
      if (!sym) { updateResolved(); return; }

      sym.steps.forEach(function (st, i) {
        if (st.type === 'note') {
          ol.appendChild(el('li', { class: 'step note' }, [el('div', { class: 'title', text: '⚠ ' + st.title })]));
          return;
        }
        const li = el('li', { class: 'step' + (st.type === 'input' ? ' input' : '') });
        li.appendChild(el('div', { class: 'num', text: String(st.no || i + 1) }));

        // one line: step text, result buttons, optional remark
        const line = el('div', { class: 'line' });
        line.appendChild(el('div', { class: 'title', text: st.title }));

        const remark = el('input', {
          class: 'remark', autocomplete: 'off',
          placeholder: st.type === 'input' ? 'Enter value' : 'Note (optional)',
        });
        const prev = state.results[i];
        if (prev) remark.value = prev.text || '';
        remark.addEventListener('input', function () { resultFor(i).text = remark.value; updateNote(); });

        const paint = function () {
          const r = state.results[i] || { result: '' };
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
              buttons.forEach(function (bb, k) {
                const on = r.result === set[k][0];
                bb.classList.toggle('sel', on);
                bb.classList.toggle('good', on && set[k][2] === 'good');
                bb.classList.toggle('bad', on && set[k][2] === 'bad');
              });
              paint();
              updateResolved();
              updateNote();
            });
            return b;
          });
          buttons.forEach(function (b, k) {
            if (prev && prev.result === set[k][0]) {
              b.classList.add('sel');
              if (set[k][2]) b.classList.add(set[k][2]);
            }
            wrap.appendChild(b);
          });
          line.appendChild(wrap);
        }
        // below the line: remark (shown by "+ Note"), how-to text and commands
        const extra = el('div', { class: 'extra' });
        if (st.type === 'input') {
          line.appendChild(remark);              // the value to fill in stays on the line
        } else {
          const noteBtn = el('button', { type: 'button', class: 'notebtn', text: '+ Note' });
          const hasText = !!(prev && prev.text);
          remark.hidden = !hasText;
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
      updateResolved();
    }

    $('resetSteps').addEventListener('click', function () {
      state.results = {};
      renderSteps();
      updateNote();
    });

    /* --- database --- */
    function applyModel(m, label) {
      if (!m.length) {
        throw new Error('No symptoms found. The sheet "Steps" needs the columns: Symptom, Step No, Step, Type, Detail, Note.');
      }
      model = m;
      state.symptomIdx = -1;
      state.results = {};
      state.problem = $('problem').value;
      clearError();
      setStatus(model.length + ' symptoms · ' + label);
      renderList();
      renderSteps();
      updateNote();
    }

    function applyBuffer(buf, label) {
      if (typeof XLSX === 'undefined') {
        throw new Error('The Excel reader (SheetJS) did not load (blocked network or offline).');
      }
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets.Steps || wb.Sheets[wb.SheetNames[0]];
      applyModel(buildModel(XLSX.utils.sheet_to_json(ws, { defval: '' })), label);
    }

    function fetchOk(url, kind) {
      return fetch(url, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error(url + ' → HTTP ' + res.status);
        return kind === 'json' ? res.json() : res.arrayBuffer();
      });
    }

    function loadDefault() {
      setStatus('Loading database…');
      // 1) troubleshooting.xlsx (repo root, or data/ folder) so edits to the Excel go live,
      // 2) built-in copy in data.js
      const paths = ['troubleshooting.xlsx', 'data/troubleshooting.xlsx'];
      paths.reduce(function (chain, path) {
        return chain.catch(function () {
          return fetchOk(path, 'buf').then(function (buf) { return { buf: buf, path: path }; });
        });
      }, Promise.reject())
        .then(function (r) { applyBuffer(r.buf, r.path); })
        .catch(function () {
          if (Array.isArray(root.PD_DATA) && root.PD_DATA.length) {
            applyModel(buildModel(root.PD_DATA), 'built-in data');
            return;
          }
          setStatus('No database loaded');
          showError('Could not load the database (data.js and troubleshooting.xlsx are missing). ' +
            'Upload all project files to the same GitHub repo folder, or use “Load Excel…”.');
          renderList();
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
    $('clearAll').addEventListener('click', function () {
      if (!confirm('Clear customer details, problem and step results for a new call?')) return;
      Object.keys(BIND).forEach(function (id) { if ($(id)) $(id).value = ''; });
      resetAddress();
      $('problem').value = '';
      $('symptomSearch').value = '';
      const fresh = freshState();
      Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; });
      noteDirty = false;
      renderList();
      renderSteps();
      updateNote();
    });

    resetAddress();
    updateNote();
    renderList();
    loadDefault();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
