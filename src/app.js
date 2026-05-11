/* QR. -- offline QR generator + scanner. MIT. */
(function () {
  'use strict';

  // ---------- tiny helpers ----------
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var on = function (el, ev, fn) { el.addEventListener(ev, fn); };
  var debounce = function (fn, ms) {
    var t;
    return function () {
      var a = arguments, c = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(c, a); }, ms);
    };
  };
  var escAttr = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var byteLength = function (s) { return new Blob([s]).size; };

  // ---------- theme ----------
  var themeBtn = $('#theme-toggle');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('qr.theme', t); } catch (e) {}
  }
  on(themeBtn, 'click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
      // Only follow OS if user hasn't picked one
      if (!localStorage.getItem('qr.theme')) {
        applyTheme(e.matches ? 'dark' : 'light');
      }
    });
  }

  // ---------- section nav ----------
  function showSection(id) {
    $$('.section').forEach(function (s) { s.classList.toggle('is-visible', s.id === id); });
    $$('.section-nav__link').forEach(function (a) { a.classList.toggle('is-active', a.dataset.section === id); });
    if (id !== 'scan') stopScan();
    if (id === 'history') renderHistory();
    // Scroll to top of main on small screens
    if (window.innerWidth < 880) window.scrollTo({ top: 0, behavior: 'instant' });
  }
  $$('.section-nav__link').forEach(function (a) {
    on(a, 'click', function (e) {
      e.preventDefault();
      var id = a.dataset.section;
      history.replaceState(null, '', '#' + id);
      showSection(id);
    });
  });
  if (location.hash && /^#(generate|scan|history)$/.test(location.hash)) {
    showSection(location.hash.slice(1));
  }

  // ---------- payload type forms ----------
  var FORMS = {
    url: function () {
      return form([
        textField('url', 'URL', 'https://example.com', { hint: 'https:// will be added if missing.' })
      ]);
    },
    text: function () {
      return form([
        textareaField('text', 'Plain text', 'Anything that fits in a QR.')
      ]);
    },
    wifi: function () {
      return form([
        textField('ssid', 'Network name (SSID)', 'MyNetwork'),
        textField('password', 'Password', '', { type: 'password' }),
        selectField('security', 'Security', [
          ['WPA', 'WPA / WPA2 / WPA3'],
          ['WEP', 'WEP'],
          ['nopass', 'Open / no password']
        ]),
        checkboxField('hidden', 'Hidden network')
      ]);
    },
    vcard: function () {
      return form([
        textField('firstName', 'First name', 'Ada'),
        textField('lastName',  'Last name',  'Lovelace'),
        textField('org',       'Organisation', 'Analytical Engine Co.'),
        textField('title',     'Title', 'Mathematician'),
        textField('tel',       'Phone', '+44 20 7946 0000'),
        textField('email',     'Email', 'ada@example.com'),
        textField('url',       'Website', 'https://example.com'),
        textareaField('address', 'Address', 'Street, city, postcode', { full: true })
      ]);
    },
    email: function () {
      return form([
        textField('to',      'To',      'name@example.com'),
        textField('subject', 'Subject', 'Hello', { full: true }),
        textareaField('body','Body',    'Message body', { full: true })
      ]);
    },
    sms: function () {
      return form([
        textField('number',  'Number',  '+44 7700 900000'),
        textareaField('message', 'Message', 'Pre-filled SMS text', { full: true })
      ]);
    },
    tel: function () {
      return form([
        textField('number', 'Phone number', '+44 7700 900000', { full: true })
      ]);
    },
    geo: function () {
      return form([
        textField('lat',   'Latitude',  '51.5074'),
        textField('lng',   'Longitude', '-0.1278'),
        textField('label', 'Label (optional)', 'London', { full: true })
      ]);
    },
    event: function () {
      return form([
        textField('title',    'Title',    'Coffee', { full: true }),
        textField('location', 'Location', 'A nice place', { full: true }),
        textareaField('description', 'Description', '', { full: true }),
        textField('start', 'Starts',  '', { type: 'datetime-local' }),
        textField('end',   'Ends',    '', { type: 'datetime-local' }),
        checkboxField('allDay', 'All-day event')
      ]);
    },
    raw: function () {
      return form([
        textareaField('payload', 'Raw payload', 'Bytes go here, exactly as-is.', { full: true, big: true })
      ]);
    }
  };

  function form(fields) {
    var f = document.createElement('div');
    f.className = 'field-grid';
    fields.forEach(function (n) { f.appendChild(n); });
    return f;
  }
  function textField(name, label, placeholder, opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'field' + (opts.full ? ' field--full' : '');
    var id = 'f-' + name;
    wrap.innerHTML =
      '<label class="field__label" for="' + id + '">' + escAttr(label) + '</label>' +
      '<input class="input" id="' + id + '" name="' + escAttr(name) + '" type="' + (opts.type || 'text') + '" placeholder="' + escAttr(placeholder || '') + '"' + (opts.type === 'password' ? ' autocomplete="off"' : '') + '>' +
      (opts.hint ? '<span class="field__hint">' + escAttr(opts.hint) + '</span>' : '');
    return wrap;
  }
  function textareaField(name, label, placeholder, opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'field' + (opts.full ? ' field--full' : '');
    var id = 'f-' + name;
    wrap.innerHTML =
      '<label class="field__label" for="' + id + '">' + escAttr(label) + '</label>' +
      '<textarea class="textarea" id="' + id + '" name="' + escAttr(name) + '"' + (opts.big ? ' style="min-height:8rem"' : '') + ' placeholder="' + escAttr(placeholder || '') + '"></textarea>';
    return wrap;
  }
  function selectField(name, label, options) {
    var wrap = document.createElement('div');
    wrap.className = 'field';
    var id = 'f-' + name;
    var opts = options.map(function (o) { return '<option value="' + escAttr(o[0]) + '">' + escAttr(o[1]) + '</option>'; }).join('');
    wrap.innerHTML =
      '<label class="field__label" for="' + id + '">' + escAttr(label) + '</label>' +
      '<select class="select" id="' + id + '" name="' + escAttr(name) + '">' + opts + '</select>';
    return wrap;
  }
  function checkboxField(name, label) {
    var wrap = document.createElement('div');
    wrap.className = 'field';
    var id = 'f-' + name;
    wrap.innerHTML = '<label class="checkbox" for="' + id + '"><input type="checkbox" id="' + id + '" name="' + escAttr(name) + '"> ' + escAttr(label) + '</label>';
    return wrap;
  }

  // ---------- payload encoders ----------
  var wifiEsc = function (s) { return String(s == null ? '' : s).replace(/([\\;,":])/g, '\\$1'); };
  var vcardEsc = function (s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); };
  var icalEsc  = function (s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); };

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function icalDate(localStr, allDay) {
    if (!localStr) return '';
    if (allDay) return localStr.replace(/-/g, '').slice(0, 8);
    var d = new Date(localStr);
    if (isNaN(d.getTime())) return '';
    return d.getUTCFullYear()
      + pad(d.getUTCMonth() + 1)
      + pad(d.getUTCDate())
      + 'T'
      + pad(d.getUTCHours())
      + pad(d.getUTCMinutes())
      + pad(d.getUTCSeconds())
      + 'Z';
  }

  var ENCODERS = {
    url: function (v) {
      var u = (v.url || '').trim();
      if (!u) return '';
      if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      return u;
    },
    text: function (v) { return v.text || ''; },
    wifi: function (v) {
      if (!v.ssid) return '';
      var sec = v.security || 'WPA';
      var p = sec === 'nopass' ? '' : (v.password || '');
      return 'WIFI:T:' + sec + ';S:' + wifiEsc(v.ssid) + ';' +
        (sec === 'nopass' ? '' : 'P:' + wifiEsc(p) + ';') +
        (v.hidden ? 'H:true;' : '') + ';';
    },
    vcard: function (v) {
      if (!v.firstName && !v.lastName && !v.org && !v.tel && !v.email) return '';
      var lines = ['BEGIN:VCARD', 'VERSION:3.0'];
      var fn = [v.firstName, v.lastName].filter(Boolean).join(' ').trim();
      if (fn) lines.push('FN:' + vcardEsc(fn));
      lines.push('N:' + vcardEsc(v.lastName || '') + ';' + vcardEsc(v.firstName || '') + ';;;');
      if (v.org)     lines.push('ORG:'   + vcardEsc(v.org));
      if (v.title)   lines.push('TITLE:' + vcardEsc(v.title));
      if (v.tel)     lines.push('TEL;TYPE=CELL:' + vcardEsc(v.tel));
      if (v.email)   lines.push('EMAIL:' + vcardEsc(v.email));
      if (v.url)     lines.push('URL:'   + vcardEsc(v.url));
      if (v.address) lines.push('ADR:;;' + vcardEsc(v.address.replace(/\n/g, ', ')) + ';;;;');
      lines.push('END:VCARD');
      return lines.join('\n');
    },
    email: function (v) {
      if (!v.to) return '';
      var qs = [];
      if (v.subject) qs.push('subject=' + encodeURIComponent(v.subject));
      if (v.body)    qs.push('body='    + encodeURIComponent(v.body));
      return 'mailto:' + v.to + (qs.length ? '?' + qs.join('&') : '');
    },
    sms: function (v) {
      if (!v.number) return '';
      return 'SMSTO:' + v.number + (v.message ? ':' + v.message : '');
    },
    tel: function (v) {
      if (!v.number) return '';
      return 'tel:' + v.number.replace(/[^0-9+]/g, '');
    },
    geo: function (v) {
      if (!v.lat || !v.lng) return '';
      var lat = parseFloat(v.lat), lng = parseFloat(v.lng);
      if (isNaN(lat) || isNaN(lng)) return '';
      var base = 'geo:' + lat + ',' + lng;
      if (v.label) base += '?q=' + lat + ',' + lng + '(' + encodeURIComponent(v.label) + ')';
      return base;
    },
    event: function (v) {
      if (!v.title || !v.start) return '';
      var dtStart = icalDate(v.start, v.allDay);
      var dtEnd   = icalDate(v.end || v.start, v.allDay);
      var dtFmt = v.allDay ? ';VALUE=DATE' : '';
      var lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//qr-local//EN',
        'BEGIN:VEVENT',
        'UID:' + Date.now() + '@qr.local',
        'DTSTAMP:' + icalDate(new Date().toISOString().slice(0, 19), false),
        'SUMMARY:' + icalEsc(v.title),
        'DTSTART' + dtFmt + ':' + dtStart,
        'DTEND'   + dtFmt + ':' + dtEnd
      ];
      if (v.location)    lines.push('LOCATION:'    + icalEsc(v.location));
      if (v.description) lines.push('DESCRIPTION:' + icalEsc(v.description));
      lines.push('END:VEVENT', 'END:VCALENDAR');
      return lines.join('\n');
    },
    raw: function (v) { return v.payload || ''; }
  };

  // ---------- state ----------
  var state = {
    type: 'url',
    ec: 'M',
    size: 512,
    margin: 4,
    fg: '#171513',
    bg: '#f5f1e8',
    logo: null,        // { dataUrl, name, image }
    logoSize: 22,
    payload: '',
    lastQr: null
  };

  // ---------- form rendering & input collection ----------
  var formPanel = $('#form-panel');

  function mountForm(type) {
    formPanel.innerHTML = '';
    formPanel.appendChild(FORMS[type]());
    $$('input, select, textarea', formPanel).forEach(function (el) {
      var ev = (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'datetime-local' || el.type === 'color') ? 'change' : 'input';
      on(el, ev, scheduleRender);
    });
    scheduleRender();
  }

  function collectFormValues() {
    var out = {};
    $$('input, select, textarea', formPanel).forEach(function (el) {
      if (!el.name) return;
      out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return out;
  }

  // type tabs
  $$('.type-tab').forEach(function (btn) {
    on(btn, 'click', function () {
      $$('.type-tab').forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-selected', 'false'); });
      btn.classList.add('is-active');
      btn.setAttribute('aria-selected', 'true');
      state.type = btn.dataset.type;
      mountForm(state.type);
    });
  });

  // ---------- options wiring ----------
  $$('#ec-segments button').forEach(function (b) {
    on(b, 'click', function () {
      $$('#ec-segments button').forEach(function (x) { x.classList.remove('is-active'); });
      b.classList.add('is-active');
      state.ec = b.dataset.ec;
      if (state.logo && state.ec !== 'H') {
        // user lowered EC with logo present -- warn
        $('#logo-warning').classList.add('is-shown');
        $('#logo-warning').textContent = 'A logo overlay needs error correction H to remain reliably scannable. Consider raising it back.';
      } else {
        $('#logo-warning').classList.remove('is-shown');
      }
      scheduleRender();
    });
  });

  function bindRange(id, outId, suffix, prop, parser) {
    var el = $('#' + id), out = $('#' + outId);
    on(el, 'input', function () {
      var v = parser ? parser(el.value) : Number(el.value);
      state[prop] = v;
      out.textContent = v + suffix;
      scheduleRender();
    });
  }
  bindRange('opt-size',      'opt-size-out',      'px',         'size');
  bindRange('opt-margin',    'opt-margin-out',    ' modules',   'margin');
  bindRange('opt-logo-size', 'opt-logo-size-out', '%',          'logoSize');

  function bindColor(colorId, hexId, prop) {
    var c = $('#' + colorId), h = $('#' + hexId);
    on(c, 'input', function () { h.value = c.value; state[prop] = c.value; scheduleRender(); });
    on(h, 'input', function () {
      var v = h.value.trim();
      if (/^#[0-9a-f]{6}$/i.test(v)) { c.value = v; state[prop] = v; scheduleRender(); }
    });
  }
  bindColor('opt-fg', 'opt-fg-hex', 'fg');
  bindColor('opt-bg', 'opt-bg-hex', 'bg');

  // logo
  var logoDrop = $('#logo-drop'), logoInput = $('#opt-logo'),
      logoPreview = $('#logo-preview'), logoPreviewImg = $('#logo-preview-img'),
      logoPreviewName = $('#logo-preview-name'), logoRemove = $('#logo-remove'),
      logoWarning = $('#logo-warning');

  function loadLogoFile(file) {
    if (!file || !/^image\//.test(file.type)) return;
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        state.logo = { dataUrl: r.result, name: file.name, image: img };
        logoPreviewImg.src = r.result;
        logoPreviewName.textContent = file.name;
        logoPreview.classList.add('is-shown');
        // force EC=H
        if (state.ec !== 'H') {
          state.ec = 'H';
          $$('#ec-segments button').forEach(function (b) { b.classList.toggle('is-active', b.dataset.ec === 'H'); });
          logoWarning.textContent = 'Logo overlay added &mdash; error correction raised to H so the code stays scannable.';
          logoWarning.classList.add('is-shown');
        }
        scheduleRender();
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  on(logoInput, 'change', function (e) { loadLogoFile(e.target.files[0]); });
  ['dragenter', 'dragover'].forEach(function (ev) {
    on(logoDrop, ev, function (e) { e.preventDefault(); logoDrop.classList.add('is-dragging'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    on(logoDrop, ev, function (e) { e.preventDefault(); logoDrop.classList.remove('is-dragging'); });
  });
  on(logoDrop, 'drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadLogoFile(e.dataTransfer.files[0]);
  });
  on(logoRemove, 'click', function (e) {
    e.preventDefault();
    state.logo = null;
    logoInput.value = '';
    logoPreview.classList.remove('is-shown');
    logoWarning.classList.remove('is-shown');
    scheduleRender();
  });

  // ---------- QR rendering ----------
  var qrHost = $('#qr-host');
  var metaVersion = $('#meta-version'), metaModules = $('#meta-modules'),
      metaEc = $('#meta-ec'), metaBytes = $('#meta-bytes');

  function buildSvg(qr, opts) {
    var n = qr.getModuleCount();
    var margin = opts.margin;
    var total = n + margin * 2;
    var path = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) {
          path += 'M' + (c + margin) + ' ' + (r + margin) + 'h1v1h-1z';
        }
      }
    }
    var w = opts.size;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="' + w + '" height="' + w + '" shape-rendering="crispEdges">' +
      '<rect class="bg" width="' + total + '" height="' + total + '" fill="' + opts.bg + '"/>' +
      '<path class="fg" d="' + path + '" fill="' + opts.fg + '"/>' +
      '</svg>';
  }

  function renderToCanvas(qr, opts, canvas) {
    var n = qr.getModuleCount();
    var margin = opts.margin;
    var total = n + margin * 2;
    var size = opts.size;
    var scale = Math.floor(size / total);
    if (scale < 1) scale = 1;
    var px = total * scale;
    canvas.width = px;
    canvas.height = px;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = opts.fg;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
      }
    }
    if (opts.logo && opts.logo.image) {
      var pct = Math.min(30, Math.max(8, opts.logoSize)) / 100;
      var hole = Math.round(px * pct);
      // round up to module multiple
      hole = Math.ceil(hole / scale) * scale;
      var holeX = Math.round((px - hole) / 2);
      var holeY = holeX;
      ctx.fillStyle = opts.bg;
      ctx.fillRect(holeX - scale, holeY - scale, hole + scale * 2, hole + scale * 2);
      var img = opts.logo.image;
      var ratio = img.width / img.height;
      var iw = hole, ih = hole;
      if (ratio > 1) ih = hole / ratio; else iw = hole * ratio;
      ctx.drawImage(img, holeX + (hole - iw) / 2, holeY + (ih === hole ? 0 : (hole - ih) / 2), iw, ih);
    }
    return canvas;
  }

  var renderCanvas = document.createElement('canvas');

  function render() {
    var values = collectFormValues();
    var encoded = '';
    try { encoded = ENCODERS[state.type](values); } catch (e) { encoded = ''; }
    state.payload = encoded;

    if (!encoded) {
      qrHost.classList.add('is-empty');
      qrHost.classList.remove('is-invalid');
      qrHost.innerHTML = '';
      metaVersion.textContent = 'v—';
      metaModules.textContent = '— modules';
      metaEc.textContent = 'EC ' + state.ec;
      metaBytes.textContent = '0 bytes';
      $$('.export-btn').forEach(function (b) { b.disabled = true; });
      state.lastQr = null;
      return;
    }

    var qr;
    try {
      qr = qrcode(0, state.ec);
      qr.addData(encoded);
      qr.make();
    } catch (e) {
      qrHost.classList.add('is-invalid');
      metaBytes.textContent = byteLength(encoded) + ' bytes (too long for QR)';
      return;
    }

    qrHost.classList.remove('is-empty', 'is-invalid');
    state.lastQr = qr;

    if (state.logo) {
      // render via canvas to allow logo overlay
      var c = renderToCanvas(qr, state, renderCanvas);
      qrHost.innerHTML = '';
      var img = new Image();
      img.src = c.toDataURL('image/png');
      img.alt = 'QR code';
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.imageRendering = 'pixelated';
      qrHost.appendChild(img);
    } else {
      qrHost.innerHTML = buildSvg(qr, state);
    }

    var n = qr.getModuleCount();
    // type number = (n - 17) / 4 for QR codes
    var version = (n - 17) / 4;
    metaVersion.textContent = 'v' + version;
    metaModules.textContent = n + '×' + n;
    metaEc.textContent = 'EC ' + state.ec;
    metaBytes.textContent = byteLength(encoded) + ' bytes';

    $$('.export-btn').forEach(function (b) { b.disabled = false; });

    saveHistoryEntry(values, encoded);
  }

  var scheduleRender = debounce(render, 140);

  // ---------- exports ----------
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 0);
  }
  function toastBtn(btn, text) {
    var orig = btn.textContent;
    btn.textContent = text;
    btn.classList.add('is-toast');
    setTimeout(function () { btn.textContent = orig; btn.classList.remove('is-toast'); }, 1200);
  }

  function filenameSlug() {
    var s = (state.payload || 'qr').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40).toLowerCase();
    return s || 'qr';
  }

  $$('.export-btn').forEach(function (b) {
    on(b, 'click', function () {
      if (b.disabled) return;
      var kind = b.dataset.export;
      if (kind === 'svg') {
        if (!state.lastQr) return;
        var svg = buildSvg(state.lastQr, state);
        downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), filenameSlug() + '.svg');
        toastBtn(b, 'Saved');
      } else if (kind === 'png') {
        if (!state.lastQr) return;
        var c = document.createElement('canvas');
        renderToCanvas(state.lastQr, state, c);
        c.toBlob(function (blob) {
          downloadBlob(blob, filenameSlug() + '.png');
          toastBtn(b, 'Saved');
        }, 'image/png');
      } else if (kind === 'copy') {
        if (!state.payload) return;
        try {
          navigator.clipboard.writeText(state.payload).then(function () { toastBtn(b, 'Copied'); }, function () {
            fallbackCopy(state.payload); toastBtn(b, 'Copied');
          });
        } catch (e) {
          fallbackCopy(state.payload); toastBtn(b, 'Copied');
        }
      } else if (kind === 'print') {
        window.print();
      }
    });
  });

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  // ---------- history ----------
  var HISTORY_KEY = 'qr.history.v1';
  var HISTORY_MAX = 25;
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; }
  }
  function persistHistory(arr) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(arr)); } catch (e) {}
  }

  var lastSavedPayload = '';
  var saveHistoryEntry = debounce(function (values, encoded) {
    if (!encoded || encoded === lastSavedPayload) return;
    lastSavedPayload = encoded;
    var safe = JSON.parse(JSON.stringify(values));
    var passwordStripped = false;
    if (state.type === 'wifi') {
      if (safe.password) { safe.password = ''; passwordStripped = true; }
    }
    var arr = loadHistory();
    arr.unshift({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      ts: Date.now(),
      type: state.type,
      values: safe,
      ec: state.ec,
      passwordStripped: passwordStripped,
      preview: encoded.slice(0, 80)
    });
    if (arr.length > HISTORY_MAX) arr.length = HISTORY_MAX;
    persistHistory(arr);
  }, 1500);

  function tinyQr(text) {
    try {
      var q = qrcode(0, 'L');
      q.addData(text);
      q.make();
      var n = q.getModuleCount();
      var path = '';
      for (var r = 0; r < n; r++)
        for (var c = 0; c < n; c++)
          if (q.isDark(r, c)) path += 'M' + c + ' ' + r + 'h1v1h-1z';
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" width="48" height="48" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n + '" fill="transparent"/><path d="' + path + '" fill="currentColor"/></svg>';
    } catch (e) { return ''; }
  }

  function fmtTime(ts) {
    var d = new Date(ts);
    var sameDay = (new Date()).toDateString() === d.toDateString();
    return sameDay
      ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function renderHistory() {
    var arr = loadHistory();
    var list = $('#history-list'), empty = $('#history-empty'), countEl = $('#history-count');
    countEl.textContent = arr.length;
    if (!arr.length) { list.hidden = true; empty.style.display = ''; return; }
    list.hidden = false; empty.style.display = 'none';
    list.innerHTML = arr.map(function (e) {
      return '<li class="history__item" data-id="' + escAttr(e.id) + '">' +
        '<span class="history__thumb" style="color:var(--ink)">' + tinyQr(e.preview) + '</span>' +
        '<span class="history__type">' + escAttr(e.type) + '</span>' +
        '<span class="history__payload">' + escAttr(e.preview) + (e.passwordStripped ? ' <em>(password not stored)</em>' : '') + '</span>' +
        '<span class="history__time">' + fmtTime(e.ts) + '</span>' +
        '<span class="history__actions">' +
          '<button class="restore" type="button">Restore</button>' +
          '<button class="delete" type="button">Delete</button>' +
        '</span>' +
      '</li>';
    }).join('');
    $$('.history__item', list).forEach(function (li) {
      var id = li.dataset.id;
      $('.restore', li).addEventListener('click', function () { restoreHistory(id); });
      $('.delete',  li).addEventListener('click', function () { deleteHistory(id); });
    });
  }

  function restoreHistory(id) {
    var arr = loadHistory();
    var entry = arr.filter(function (e) { return e.id === id; })[0];
    if (!entry) return;
    // switch type tab
    $$('.type-tab').forEach(function (b) {
      var on = b.dataset.type === entry.type;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    state.type = entry.type;
    mountForm(state.type);
    // populate
    Object.keys(entry.values || {}).forEach(function (k) {
      var el = formPanel.querySelector('[name="' + CSS.escape(k) + '"]');
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!entry.values[k];
      else el.value = entry.values[k] || '';
    });
    // ec
    state.ec = entry.ec || 'M';
    $$('#ec-segments button').forEach(function (b) { b.classList.toggle('is-active', b.dataset.ec === state.ec); });
    showSection('generate');
    location.hash = '#generate';
    scheduleRender();
  }

  function deleteHistory(id) {
    var arr = loadHistory().filter(function (e) { return e.id !== id; });
    persistHistory(arr);
    renderHistory();
  }

  on($('#history-clear'), 'click', function () {
    if (!confirm('Clear all history? This cannot be undone.')) return;
    persistHistory([]);
    lastSavedPayload = '';
    renderHistory();
  });

  // ---------- scan ----------
  var scanStream = null, scanRaf = 0, scanCanvas = $('#scan-canvas'), scanVideo = $('#scan-video'),
      scanStage = $('#scan-stage'), scanPlaceholder = $('#scan-placeholder'),
      scanStart = $('#scan-start'), scanStop = $('#scan-stop'), scanDevice = $('#scan-device'),
      scanResult = $('#scan-result'), scanResultText = $('#scan-result-text'),
      scanCopy = $('#scan-copy'), scanOpen = $('#scan-open'), scanUse = $('#scan-use');
  var lastDecoded = '';
  var scanStartedAt = 0;

  function stopScan() {
    if (scanRaf) { cancelAnimationFrame(scanRaf); scanRaf = 0; }
    if (scanStream) {
      scanStream.getTracks().forEach(function (t) { t.stop(); });
      scanStream = null;
    }
    scanVideo.style.display = 'none';
    scanPlaceholder.style.display = '';
    scanStage.classList.remove('is-running');
    scanStart.disabled = false;
    scanStop.disabled = true;
    scanStartedAt = 0;
  }

  function startScan(deviceId) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      scanPlaceholder.textContent = 'Camera API not available in this browser.';
      return;
    }
    var constraints = { video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } } };
    navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
      scanStream = stream;
      scanVideo.srcObject = stream;
      scanVideo.style.display = '';
      scanPlaceholder.style.display = 'none';
      scanStage.classList.add('is-running');
      scanStart.disabled = true;
      scanStop.disabled = false;
      scanStartedAt = performance.now();
      scanVideo.play();
      enumerateCameras();
      tickScan();
    }).catch(function (err) {
      scanPlaceholder.textContent = 'Camera error: ' + (err && err.message ? err.message : err);
    });
  }

  function enumerateCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function (devs) {
      var cams = devs.filter(function (d) { return d.kind === 'videoinput'; });
      if (!cams.length) return;
      scanDevice.disabled = false;
      var current = scanStream ? scanStream.getVideoTracks()[0].getSettings().deviceId : '';
      scanDevice.innerHTML = cams.map(function (c, i) {
        return '<option value="' + escAttr(c.deviceId) + '"' + (c.deviceId === current ? ' selected' : '') + '>' + escAttr(c.label || ('Camera ' + (i + 1))) + '</option>';
      }).join('');
    });
  }

  on(scanDevice, 'change', function () {
    if (scanStream) { scanStream.getTracks().forEach(function (t) { t.stop(); }); scanStream = null; }
    startScan(scanDevice.value);
  });

  function tickScan() {
    if (!scanStream) return;
    scanRaf = requestAnimationFrame(tickScan);
    if (scanVideo.readyState !== scanVideo.HAVE_ENOUGH_DATA) return;
    var w = scanVideo.videoWidth, h = scanVideo.videoHeight;
    if (!w || !h) return;
    // shrink to keep jsQR fast
    var maxDim = 480;
    var s = Math.min(1, maxDim / Math.max(w, h));
    var cw = Math.floor(w * s), ch = Math.floor(h * s);
    scanCanvas.width = cw; scanCanvas.height = ch;
    var ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(scanVideo, 0, 0, cw, ch);
    var imageData = ctx.getImageData(0, 0, cw, ch);
    // Try the fast path first; after 1.5s with no decode, also try inverted (light-on-dark) codes.
    var elapsed = performance.now() - scanStartedAt;
    var mode = (lastDecoded || elapsed < 1500) ? 'dontInvert' : 'attemptBoth';
    var code = jsQR(imageData.data, cw, ch, { inversionAttempts: mode });
    if (code && code.data) {
      handleDecoded(code.data);
    }
  }

  function handleDecoded(text) {
    if (text === lastDecoded) return;
    lastDecoded = text;
    scanResultText.textContent = text;
    scanResult.classList.add('is-shown');
    if (/^https?:\/\//i.test(text)) {
      scanOpen.style.display = '';
      scanOpen.href = text;
    } else {
      scanOpen.style.display = 'none';
    }
  }

  on(scanStart, 'click', function () { lastDecoded = ''; startScan(); });
  on(scanStop,  'click', function () { stopScan(); });
  on(scanCopy,  'click', function () {
    try { navigator.clipboard.writeText(lastDecoded); } catch (e) { fallbackCopy(lastDecoded); }
    toastBtn(scanCopy, 'Copied');
  });
  on(scanUse, 'click', function () {
    if (!lastDecoded) return;
    // pick best matching type
    var t = guessType(lastDecoded);
    $$('.type-tab').forEach(function (b) {
      var on = b.dataset.type === t;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    state.type = t;
    mountForm(state.type);
    setTimeout(function () { populateFromDecoded(t, lastDecoded); }, 0);
    showSection('generate');
    location.hash = '#generate';
  });

  function guessType(s) {
    if (/^https?:\/\//i.test(s)) return 'url';
    if (/^WIFI:/i.test(s)) return 'wifi';
    if (/^BEGIN:VCARD/i.test(s)) return 'vcard';
    if (/^mailto:/i.test(s)) return 'email';
    if (/^SMSTO:/i.test(s)) return 'sms';
    if (/^tel:/i.test(s)) return 'tel';
    if (/^geo:/i.test(s)) return 'geo';
    if (/^BEGIN:VCALENDAR/i.test(s)) return 'event';
    return 'text';
  }

  function populateFromDecoded(t, s) {
    var setVal = function (n, v) {
      var el = formPanel.querySelector('[name="' + n + '"]');
      if (el) el.value = v;
    };
    if (t === 'url')  setVal('url', s);
    else if (t === 'text') setVal('text', s);
    else if (t === 'tel')  setVal('number', s.replace(/^tel:/i, ''));
    else if (t === 'sms') {
      var m = /^SMSTO:([^:]*)(?::(.*))?$/i.exec(s) || [];
      setVal('number', m[1] || ''); setVal('message', m[2] || '');
    }
    else if (t === 'email') {
      var u; try { u = new URL(s); } catch (e) {}
      if (u) {
        setVal('to', u.pathname);
        setVal('subject', u.searchParams.get('subject') || '');
        setVal('body',    u.searchParams.get('body')    || '');
      }
    }
    else if (t === 'geo') {
      var mm = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\?q=[^()]+\(([^)]+)\))?/i.exec(s);
      if (mm) { setVal('lat', mm[1]); setVal('lng', mm[2]); setVal('label', mm[3] ? decodeURIComponent(mm[3]) : ''); }
    }
    else if (t === 'wifi') {
      var get = function (k) {
        var r = new RegExp(k + ':((?:\\\\.|[^;\\\\])*)', 'i');
        var x = r.exec(s);
        return x ? x[1].replace(/\\(.)/g, '$1') : '';
      };
      setVal('ssid', get('S'));
      setVal('password', get('P'));
      var sec = get('T') || 'WPA';
      var sel = formPanel.querySelector('[name="security"]');
      if (sel) sel.value = sec;
      var hid = formPanel.querySelector('[name="hidden"]');
      if (hid) hid.checked = /H:true/i.test(s);
    }
    else {
      // dump into raw if vcard / event
      $$('.type-tab').forEach(function (b) {
        var on = b.dataset.type === 'raw';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      state.type = 'raw';
      mountForm('raw');
      setVal('payload', s);
    }
    scheduleRender();
  }

  // ---------- shortcuts ----------
  var overlay = $('#shortcuts-overlay');
  function showShortcuts(s) { overlay.classList.toggle('is-shown', !!s); }
  on($('#shortcuts-close'), 'click', function () { showShortcuts(false); });
  on(overlay, 'click', function (e) { if (e.target === overlay) showShortcuts(false); });

  on(document, 'keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '?') { e.preventDefault(); showShortcuts(true); }
    else if (e.key === 'Escape') { showShortcuts(false); }
    else if (e.key === 'g') { showSection('generate'); location.hash = '#generate'; }
    else if (e.key === 's') { showSection('scan');     location.hash = '#scan'; }
    else if (e.key === 'h') { showSection('history');  location.hash = '#history'; }
    else if (/^[1-9]$/.test(e.key)) {
      var idx = parseInt(e.key, 10) - 1;
      var tab = $$('.type-tab')[idx];
      if (tab) tab.click();
    } else if (e.key === '0') {
      var t = $$('.type-tab')[9];
      if (t) t.click();
    }
  });

  // ---------- boot ----------
  mountForm('url');
  renderHistory();
})();
