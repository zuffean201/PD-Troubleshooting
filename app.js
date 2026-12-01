/* PD Troubleshooter
 * - Database: data/troubleshooting.xlsx (sheet "Steps"), read in the browser with SheetJS.
 * - Customer / machine details live only in this page's memory. Nothing is stored or sent anywhere.
 */
(function (root) {
  'use strict';

  /* ---------- pure logic (also used by the node test) ---------- */

  // [key, label, tone] — tone only affects the button colour
  const CHOICES = {
    action:   [['fixed', 'Works fine', 'good'], ['persist', 'Still persists', 'bad']],
    command:  [['fixed', 'Works fine', 'good'], ['persist', 'Still persists', 'bad']],
    question: [['yes', 'Yes', ''], ['no', 'No', '']],
    confirm:  [['yes', 'Confirmed', 'good'], ['no', 'Not confirmed', 'bad']],
    request:  [['received', 'Received', 'good'], ['waiting', 'Waiting for customer', '']],
  };
  const KNOWN_TYPES = ['action', 'question', 'confirm', 'input', 'command', 'request', 'note'];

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

  // rows (from the "Steps" sheet) -> [{name, steps:[{no,text,type,detail[],note}]}]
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
        type: type,
        detail: String(f.detail == null ? '' : f.detail).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean),
        note: String(f.note == null ? '' : f.note).trim(),
      });
    });
    const out = [];
    map.forEach(function (steps, name) {
      steps.sort(function (a, b) { return ((a.no && b.no) ? a.no - b.no : 0) || a.order - b.order; });
      out.push({ name: name, steps: steps });
    });
    return out;
  }

  // "house no. ..., แขวงX เขตY กรุงเทพมหานคร 10200"  /  "... ตำบลX อำเภอY จังหวัดZ 12345"
  function addressText(c, a) {
    const v = function (x) { return (x || '').trim(); };
    a = a || {};
    const parts = [];
    if (v(c.address)) parts.push(v(c.address).replace(/\s*\n\s*/g, ' '));
    if (a.sub) parts.push((a.stype || '') + a.sub);
    if (a.district) parts.push((a.dtype || '') + a.district);
    if (a.province) parts.push(a.province === 'กรุงเทพมหานคร' ? a.province : 'จังหวัด' + a.province);
    if (a.zip) parts.push(a.zip);
    return parts.join(' ');
  }

  function buildNote(s, symptom) {
    const v = function (x) { return (x || '').trim(); };
    const c = s.customer, m = s.machine;
    const L = [];
    L.push('CONTACT ID: ' + v(c.contactId));
    L.push('CUSTOMER NAME: ' + v(c.name));
    L.push('CONTACT NUMBER: ' + v(c.phone));
    L.push('ALTERNATIVE: ' + (v(c.alt) || 'N'));
    L.push('EMAIL: ' + v(c.email));
    L.push('COMPLETE ADDRESS: ' + addressText(c, s.addr));
    L.push('');
    L.push('SERIAL: ' + v(m.serial));
    L.push('MTM: ' + v(m.mtm));
    L.push('MODEL: ' + v(m.model));
    L.push('WARRANTY STATUS (OOW/IW): ' + v(m.warranty));
    L.push('');
    L.push('PROBLEM DESCRIPTION: ' + v(s.problem));
    L.push('');
    L.push('TROUBLESHOOT NOTES:');
    const steps = [];
    if (symptom) {
      symptom.steps.forEach(function (st, i) {
        if (st.type === 'note') return;
        const r = s.results[i];
        if (!r) return;
        const text = v(r.text);
        if (st.type === 'input') {
          if (text) steps.push('- ' + st.text + ': ' + text);
          return;
        }
        if (!r.result && !text) return;
        let line = '- ' + st.text;
        if (r.result) line += ' : ' + resultLabel(st.type, r.result);
        if (text) line += ' (' + text + ')';
        steps.push(line);
      });
    }
    return L.concat(steps.length ? steps : ['-']).join('\n');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { buildModel: buildModel, buildNote: buildNote, resultLabel: resultLabel, addressText: addressText };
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

  const BIND = {
    contactId: ['customer', 'contactId'], contactName: ['customer', 'name'],
    contactNumber: ['customer', 'phone'], altNumber: ['customer', 'alt'],
    email: ['customer', 'email'], address: ['customer', 'address'],
    serial: ['machine', 'serial'], mtm: ['machine', 'mtm'],
    model: ['machine', 'model'], warranty: ['machine', 'warranty'],
  };

  function init() {
    let model = [];
    let noteDirty = false;
    const state = freshState();

    function freshState() {
      return {
        customer: { contactId: '', name: '', phone: '', alt: '', email: '', address: '' },
        machine: { serial: '', mtm: '', model: '', warranty: '' },
        addr: { province: '', district: '', dtype: '', sub: '', stype: '', zip: '' },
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

    /* --- address dropdowns (province > district > subdistrict > postcode) --- */
    const ADDR = Array.isArray(root.TH_ADDRESS) ? root.TH_ADDRESS : [];
    let collator;
    try { collator = new Intl.Collator('th'); } catch (e) { collator = { compare: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; } }; }
    const byName = function (a, b) { return collator.compare(a.n, b.n); };
    const provinces = ADDR.slice().sort(byName);
    let districts = [], subs = [];

    function fillSelect(sel, placeholder, items, disabled) {
      sel.textContent = '';
      sel.appendChild(el('option', { value: '', text: placeholder }));
      items.forEach(function (it, i) { sel.appendChild(el('option', { value: String(i), text: it })); });
      sel.disabled = !!disabled;
    }
    function addrChanged() { updateNote(); }

    function resetAddress() {
      state.addr = { province: '', district: '', dtype: '', sub: '', stype: '', zip: '' };
      districts = []; subs = [];
      fillSelect($('province'), '–', provinces.map(function (p) { return p.n; }), !provinces.length);
      fillSelect($('district'), '–', [], true);
      fillSelect($('subdistrict'), '–', [], true);
      fillSelect($('postcode'), '–', [], true);
      $('districtLabel').textContent = 'District / อำเภอ-เขต';
      $('subdistrictLabel').textContent = 'Subdistrict / ตำบล-แขวง';
      $('addrHint').hidden = provinces.length > 0;
    }

    $('province').addEventListener('change', function () {
      const prov = provinces[$('province').value];
      state.addr = { province: prov ? prov.n : '', district: '', dtype: '', sub: '', stype: '', zip: '' };
      subs = [];
      districts = prov ? prov.d.slice().sort(byName) : [];
      fillSelect($('district'), '–', districts.map(function (d) { return d.n; }), !districts.length);
      fillSelect($('subdistrict'), '–', [], true);
      fillSelect($('postcode'), '–', [], true);
      const bkk = prov && prov.n === 'กรุงเทพมหานคร';
      $('districtLabel').textContent = bkk ? 'District / เขต' : 'District / อำเภอ';
      $('subdistrictLabel').textContent = bkk ? 'Subdistrict / แขวง' : 'Subdistrict / ตำบล';
      addrChanged();
    });

    $('district').addEventListener('change', function () {
      const d = districts[$('district').value];
      state.addr.district = d ? d.n : '';
      state.addr.dtype = d ? d.t : '';
      state.addr.sub = ''; state.addr.stype = ''; state.addr.zip = '';
      subs = d ? d.s.slice().sort(function (a, b) { return collator.compare(a[0], b[0]); }) : [];
      fillSelect($('subdistrict'), '–', subs.map(function (x) { return x[0]; }), !subs.length);
      // postcode list = every postcode used in this district (a subdistrict pick fills it in)
      const zips = d ? Array.from(new Set(d.s.map(function (x) { return x[1]; }))).sort() : [];
      const zsel = $('postcode');
      zsel.textContent = '';
      zsel.appendChild(el('option', { value: '', text: '–' }));
      zips.forEach(function (z) { zsel.appendChild(el('option', { value: z, text: z })); });
      zsel.disabled = !zips.length;
      if (zips.length === 1) { zsel.value = zips[0]; state.addr.zip = zips[0]; }
      addrChanged();
    });

    $('subdistrict').addEventListener('change', function () {
      const d = districts[$('district').value];
      const sub = subs[$('subdistrict').value];
      state.addr.sub = sub ? sub[0] : '';
      state.addr.stype = sub && d ? d.st : '';
      if (sub) { $('postcode').value = sub[1]; state.addr.zip = sub[1]; }
      addrChanged();
    });

    $('postcode').addEventListener('change', function () {
      state.addr.zip = $('postcode').value;
      addrChanged();
    });

    $('problem').addEventListener('input', function () { state.problem = $('problem').value; updateNote(); });

    /* --- symptom list --- */
    function renderList() {
      const q = $('symptomSearch').value.trim().toLowerCase();
      const ul = $('symptomList');
      ul.textContent = '';
      let shown = 0;
      model.forEach(function (sym, i) {
        if (q && sym.name.toLowerCase().indexOf(q) < 0) return;
        shown++;
        const li = el('li', {
          role: 'option', tabindex: '0',
          'aria-selected': i === state.symptomIdx ? 'true' : 'false',
          class: i === state.symptomIdx ? 'active' : '',
        }, [el('span', { text: sym.name }), el('span', { class: 'count', text: sym.steps.length + ' steps' })]);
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
      state.problem = model[i].name;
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
      box.textContent = '✔ Works fine after step ' + (sym.steps[hit].no || hit + 1) + ': ' + sym.steps[hit].text;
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
          ol.appendChild(el('li', { class: 'step note' }, [el('div', { class: 'title', text: '⚠ ' + st.text })]));
          return;
        }
        const li = el('li', { class: 'step' });
        li.appendChild(el('div', { class: 'num', text: String(st.no || i + 1) }));
        li.appendChild(el('div', { class: 'title', text: st.text }));
        const body = el('div', { class: 'body' });

        if (st.note) body.appendChild(el('div', { class: 'how', text: st.note }));
        if (st.detail.length) {
          const code = el('div', { class: 'code', text: st.detail.join('\n') });
          const cp = el('button', { type: 'button', text: 'Copy' });
          cp.addEventListener('click', function () {
            copyText(st.detail.join('\n')).then(function () { flash(cp, 'Copied'); }, function () { flash(cp, 'Failed'); });
          });
          code.appendChild(cp);
          body.appendChild(code);
        }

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
          const wrap = el('div', { class: 'choices', role: 'group', 'aria-label': 'Result' });
          const buttons = choicesFor(st.type).map(function (c) {
            const b = el('button', { type: 'button', class: 'choice', text: c[1] });
            b.addEventListener('click', function () {
              const r = resultFor(i);
              r.result = r.result === c[0] ? '' : c[0];
              buttons.forEach(function (bb, k) {
                const on = r.result === choicesFor(st.type)[k][0];
                bb.classList.toggle('sel', on);
                bb.classList.toggle('good', on && choicesFor(st.type)[k][2] === 'good');
                bb.classList.toggle('bad', on && choicesFor(st.type)[k][2] === 'bad');
              });
              paint();
              updateResolved();
              updateNote();
            });
            return b;
          });
          buttons.forEach(function (b, k) {
            const c = choicesFor(st.type)[k];
            if (prev && prev.result === c[0]) {
              b.classList.add('sel');
              if (c[2]) b.classList.add(c[2]);
            }
            wrap.appendChild(b);
          });
          body.appendChild(wrap);
        }
        body.appendChild(remark);
        li.appendChild(body);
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
