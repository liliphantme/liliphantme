/* 縦書きリーダー — vertical RTL Japanese reader with tap-to-translate (JP→ZH). */
(() => {
  'use strict';

  // ---- PDF.js worker ----
  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const reader = $('reader');
  const empty = $('empty');
  const fileInput = $('fileInput');
  const popup = $('popup');
  const popupBody = $('popupBody');
  const settings = $('settings');
  const loading = $('loading');
  const loadingText = $('loadingText');
  const toastEl = $('toast');
  const progressEl = $('progress');
  const navPrev = $('navPrev');
  const navNext = $('navNext');

  // ---- Settings persistence ----
  const LS = {
    key: 'jr_openai_key',
    model: 'jr_openai_model',
    fs: 'jr_font_size',
    font: 'jr_font_family',
  };
  const getKey = () => (localStorage.getItem(LS.key) || '').trim();
  const getModel = () => (localStorage.getItem(LS.model) || 'gpt-4o-mini').trim();

  let fontSize = parseInt(localStorage.getItem(LS.fs) || '22', 10);
  function applyFontSize() {
    fontSize = Math.max(14, Math.min(48, fontSize));
    document.documentElement.style.setProperty('--fs', fontSize + 'px');
    localStorage.setItem(LS.fs, String(fontSize));
  }
  function applyFontFamily() {
    const fam = localStorage.getItem(LS.font) || 'mincho';
    document.documentElement.style.setProperty(
      '--body-font', fam === 'gothic' ? 'var(--gothic)' : 'var(--serif)');
  }
  applyFontSize();
  applyFontFamily();

  // ---- Helpers ----
  let toastTimer = null;
  function toast(msg, ms = 3200) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }
  function showLoading(text) { loadingText.textContent = text || '読み込み中…'; loading.hidden = false; }
  function hideLoading() { loading.hidden = true; }

  // ---- PDF loading & rendering ----
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) await openPdf(file);
    fileInput.value = ''; // allow re-opening the same file
  });
  $('emptyOpen').addEventListener('click', () => fileInput.click());

  async function openPdf(file) {
    if (!window.pdfjsLib) { toast('PDFライブラリの読み込みに失敗しました（ネット接続を確認）'); return; }
    showLoading('PDFを解析中…');
    try {
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      const paragraphs = await extractParagraphs(pdf);
      renderParagraphs(paragraphs);
      empty.hidden = true;
      navPrev.hidden = false;
      navNext.hidden = false;
      // Start at the beginning (right edge) of vertical-rl text.
      requestAnimationFrame(() => {
        reader.scrollLeft = reader.scrollWidth;
        updateProgress();
      });
    } catch (err) {
      console.error(err);
      toast('PDFを開けませんでした: ' + (err && err.message ? err.message : err));
    } finally {
      hideLoading();
    }
  }

  // Extract text from all pages into an array of paragraph strings.
  async function extractParagraphs(pdf) {
    const paras = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      showLoading(`本文を抽出中… ${p}/${pdf.numPages}`);
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let line = '';
      const pageLines = [];
      for (const item of tc.items) {
        line += item.str;
        if (item.hasEOL) { pageLines.push(line); line = ''; }
      }
      if (line) pageLines.push(line);

      // Merge lines into paragraphs: blank line => paragraph break.
      let cur = '';
      for (const l of pageLines) {
        if (l.trim() === '') {
          if (cur.trim()) paras.push({ text: cur });
          cur = '';
        } else {
          cur += l;
        }
      }
      if (cur.trim()) paras.push({ text: cur });
      if (p < pdf.numPages) paras.push({ sep: true });
    }
    // Fallback: a PDF with no extractable text (e.g. scanned images).
    const hasText = paras.some((x) => x.text && x.text.trim());
    if (!hasText) throw new Error('テキストを抽出できません（画像PDFの可能性）');
    return paras;
  }

  function renderParagraphs(paras) {
    const frag = document.createDocumentFragment();
    for (const item of paras) {
      const p = document.createElement('p');
      if (item.sep) {
        p.className = 'page-sep';
        p.textContent = '　'; // ideographic space, keeps a visible gap
      } else {
        p.textContent = item.text;
      }
      frag.appendChild(p);
    }
    reader.replaceChildren(frag);
  }

  // ---- Reading progress ----
  function updateProgress() {
    const max = reader.scrollWidth - reader.clientWidth;
    if (max <= 0) { progressEl.textContent = '100%'; return; }
    // Beginning is at scrollLeft === max (right edge); end at 0 (left edge).
    const pct = Math.round((1 - reader.scrollLeft / max) * 100);
    progressEl.textContent = Math.max(0, Math.min(100, pct)) + '%';
  }
  reader.addEventListener('scroll', () => {
    // Throttle with rAF.
    if (reader._raf) return;
    reader._raf = requestAnimationFrame(() => { reader._raf = null; updateProgress(); });
  });

  // Page navigation (vertical-rl: forward = scroll left = lower scrollLeft).
  function pageStep() { return Math.max(120, reader.clientWidth * 0.9); }
  navNext.addEventListener('click', () => {
    reader.scrollBy({ left: -pageStep(), behavior: 'smooth' });
  });
  navPrev.addEventListener('click', () => {
    reader.scrollBy({ left: pageStep(), behavior: 'smooth' });
  });

  // ---- Font size controls ----
  $('fontPlus').addEventListener('click', () => { fontSize += 2; applyFontSize(); });
  $('fontMinus').addEventListener('click', () => { fontSize -= 2; applyFontSize(); });

  // ---- Tap detection (tap = translate, drag = scroll) ----
  let down = null;
  reader.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: Date.now() };
  });
  reader.addEventListener('pointercancel', () => { down = null; });
  reader.addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    const moved = Math.hypot(dx, dy);
    const dt = Date.now() - down.t;
    down = null;
    if (moved < 12 && dt < 600) handleTap(e.clientX, e.clientY);
  });

  function caretInfo(x, y) {
    let node = null, offset = 0;
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      if (r) { node = r.startContainer; offset = r.startOffset; }
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(x, y);
      if (pos) { node = pos.offsetNode; offset = pos.offset; }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    return { text: node.textContent, offset };
  }

  const SENTENCE_ENDERS = '。．!！?？\n「」『』';
  function sentenceAround(text, idx) {
    let start = 0, end = text.length;
    for (let i = idx - 1; i >= 0; i--) {
      if (SENTENCE_ENDERS.includes(text[i])) { start = i + 1; break; }
    }
    for (let i = idx; i < text.length; i++) {
      if (SENTENCE_ENDERS.includes(text[i])) { end = i + 1; break; }
    }
    return { sentence: text.slice(start, end), rel: idx - start };
  }

  function handleTap(x, y) {
    const info = caretInfo(x, y);
    if (!info) { hidePopup(); return; }
    let { text, offset } = info;
    if (!text || !text.trim()) { hidePopup(); return; }
    if (offset >= text.length) offset = text.length - 1;
    if (offset < 0) offset = 0;

    const { sentence, rel } = sentenceAround(text, offset);
    let r = rel;
    if (r >= sentence.length) r = sentence.length - 1;
    if (r < 0) r = 0;
    const tappedChar = sentence[r];
    // Skip taps that land on whitespace/punctuation only.
    if (!tappedChar || /\s/.test(tappedChar)) { hidePopup(); return; }

    const marked = sentence.slice(0, r) + '〖' + tappedChar + '〗' + sentence.slice(r + 1);

    const key = getKey();
    if (!key) {
      toast('設定でOpenAI APIキーを入力してください');
      openSettings();
      return;
    }
    showPopupLoading(x, y, tappedChar);
    translate(marked, key, getModel())
      .then((data) => fillPopup(data))
      .catch((err) => fillPopupError(err && err.message ? err.message : String(err)));
  }

  // ---- OpenAI translation ----
  const SYSTEM_PROMPT =
    'You are a Japanese-to-Chinese reading dictionary inside an e-book reader. ' +
    'You receive one Japanese sentence in which a single character is wrapped in 〖 〗. ' +
    'Identify the complete word (as a native reader segments it, including okurigana and ' +
    'inflectional endings) that contains the marked character. ' +
    'Respond with STRICT JSON only, no markdown, with exactly these keys: ' +
    '"word" (the word\'s surface form as it appears in the text), ' +
    '"reading" (the reading of that word in KATAKANA), ' +
    '"chinese" (a concise Simplified Chinese gloss of the word; separate multiple senses with 、), ' +
    '"sentence_zh" (a natural Simplified Chinese translation of the whole sentence, without the 〖〗 marks).';

  async function translate(markedSentence, key, model) {
    const body = {
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: markedSentence },
      ],
    };
    let res;
    try {
      res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error('ネットワークエラー（接続を確認してください）');
    }
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = j.error && j.error.message ? j.error.message : ''; } catch (_) {}
      if (res.status === 401) throw new Error('APIキーが無効です（401）');
      if (res.status === 429) throw new Error('レート制限／残高不足（429）');
      throw new Error(`OpenAIエラー ${res.status}${detail ? ': ' + detail : ''}`);
    }
    const json = await res.json();
    const content = json.choices && json.choices[0] && json.choices[0].message
      ? json.choices[0].message.content : '';
    let data;
    try { data = JSON.parse(content); }
    catch (_) { throw new Error('応答を解析できませんでした'); }
    return data;
  }

  // ---- Popup ----
  function positionPopup(x, y) {
    popup.hidden = false;
    const pw = popup.offsetWidth, ph = popup.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    const m = 10;
    let left = x - pw / 2;
    let top = y + 16;
    if (top + ph + m > vh) top = y - ph - 16;        // flip above if no room below
    if (top < m) top = m;
    left = Math.max(m, Math.min(left, vw - pw - m));
    popup.style.left = left + 'px';
    popup.style.top = top + 'px';
  }

  let lastTap = { x: 0, y: 0 };
  function showPopupLoading(x, y, ch) {
    lastTap = { x, y };
    popupBody.innerHTML =
      '<div class="pp-loading"><span class="pp-spinner"></span>「' + escapeHtml(ch) + '」を調べています…</div>';
    popup.hidden = false;
    // Position after content is laid out.
    requestAnimationFrame(() => positionPopup(x, y));
  }

  function fillPopup(d) {
    const word = d.word || '';
    const reading = d.reading || '';
    const chinese = d.chinese || '';
    const sentenceZh = d.sentence_zh || '';
    let html = '';
    html += '<div class="pp-word">' + escapeHtml(word) + '</div>';
    if (reading) html += '<div class="pp-reading">' + escapeHtml(reading) + '</div>';
    html += '<div class="pp-label">意味 · 中文</div>';
    html += '<div class="pp-zh">' + escapeHtml(chinese) + '</div>';
    if (sentenceZh) {
      html += '<hr class="pp-sep" />';
      html += '<div class="pp-label">この文</div>';
      html += '<div class="pp-sentence">' + escapeHtml(sentenceZh) + '</div>';
    }
    popupBody.innerHTML = html;
    requestAnimationFrame(() => positionPopup(lastTap.x, lastTap.y));
  }

  function fillPopupError(msg) {
    popupBody.innerHTML = '<div class="pp-err">⚠︎ ' + escapeHtml(msg) + '</div>';
    requestAnimationFrame(() => positionPopup(lastTap.x, lastTap.y));
  }

  function hidePopup() { popup.hidden = true; }
  $('popupClose').addEventListener('click', hidePopup);
  // Close popup when tapping outside it (but not when tapping the reader, which
  // re-runs handleTap and manages the popup itself).
  document.addEventListener('pointerdown', (e) => {
    if (popup.hidden) return;
    if (popup.contains(e.target)) return;
    if (reader.contains(e.target)) return; // reader handles its own taps
    hidePopup();
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  // ---- Settings modal ----
  function openSettings() {
    $('apiKey').value = getKey();
    $('model').value = getModel();
    $('fontFamily').value = localStorage.getItem(LS.font) || 'mincho';
    settings.hidden = false;
  }
  function closeSettings() { settings.hidden = true; }
  $('settingsBtn').addEventListener('click', openSettings);
  $('settingsCancel').addEventListener('click', closeSettings);
  settings.addEventListener('click', (e) => { if (e.target === settings) closeSettings(); });
  $('settingsSave').addEventListener('click', () => {
    localStorage.setItem(LS.key, $('apiKey').value.trim());
    localStorage.setItem(LS.model, ($('model').value.trim() || 'gpt-4o-mini'));
    localStorage.setItem(LS.font, $('fontFamily').value);
    applyFontFamily();
    closeSettings();
    toast('設定を保存しました');
  });

  // ---- Service worker (PWA) ----
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* non-fatal */ });
    });
  }
})();
