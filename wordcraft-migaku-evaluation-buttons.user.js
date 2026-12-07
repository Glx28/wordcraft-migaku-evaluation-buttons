// ==UserScript==
// @name         Wordcraft · Migaku evaluation buttons
// @namespace    wordcraft-migaku-evaluation-buttons
// @version      0.2.0
// @description  Configurable evaluation buttons for Migaku Memory review.
// @match        https://study.migaku.com/*
// @run-at       document-idle
// @inject-into  page
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  /* ======================== EDIT THESE SETTINGS ======================== */
  // Enable a slot, rename its label/key, then choose pass or fail. Slots start
  // disabled so installing this script never changes review behavior by default.
  const SUPPORTED_LANGUAGES = ['yue', 'en', 'fr', 'de', 'it', 'ja', 'ko', 'zh', 'pt', 'es', 'vi'];
  const LANGUAGE_OVERRIDE = 'auto'; // auto, or one code from SUPPORTED_LANGUAGES
  const BUTTON_1 = {
    enabled: false,
    languages: SUPPORTED_LANGUAGES,
    label: 'Button 1',
    action: 'fail', // 'fail' or 'pass'
    key: 'button_1',
  };
  const BUTTON_2 = {
    enabled: false,
    languages: SUPPORTED_LANGUAGES,
    label: 'Button 2',
    action: 'fail', // 'fail' or 'pass'
    key: 'button_2',
  };
  const BUTTON_3 = {
    enabled: false,
    languages: SUPPORTED_LANGUAGES,
    label: 'Button 3',
    action: 'fail', // 'fail' or 'pass'
    key: 'button_3',
  };
  const BUTTON_4 = {
    enabled: false,
    languages: SUPPORTED_LANGUAGES,
    label: 'Button 4',
    action: 'fail', // 'fail' or 'pass'
    key: 'button_4',
  };
  const BUTTON_5 = {
    enabled: false,
    languages: SUPPORTED_LANGUAGES,
    label: 'Button 5',
    action: 'fail', // 'fail' or 'pass'
    key: 'button_5',
  };

  // These are deliberately conservative. Add a selector only after confirming
  // it in Migaku's current DOM. Accessible name/title matching is the fallback.
  const NATIVE_FAIL_SELECTORS = ['button[aria-label="ID:StudyFooter.failButton"]'];
  const NATIVE_PASS_SELECTORS = ['button[aria-label="ID:StudyFooter.passButton"]'];
  const CARD_LANGUAGE_SELECTORS = ['.UiTypo__display1[lang]', '.UiParsedTypo[lang]'];
  const EDIT_CARD_SELECTORS = ['button[aria-label="ID:Study.editButton"]'];
  const NOTES_FIELD_SELECTORS = ['[aria-label="ID:CardForm.notes"][contenteditable="true"]'];
  const NOTES_SAVE_SELECTORS = ['button[aria-label="ID:CardEdit.saveButton"]'];
  const NOTES_SAVE_CONFIRMATION_SELECTORS = [];
  const MAX_ENABLED = 5;
  /* ====================== END USER CONFIGURATION ======================= */

  const EVAL_PREFIX = 'WORDCRAFT_EVALUATION_V1 ';
  const ROOT_ID = 'wordcraft-evaluation-controls';
  const STYLE_ID = 'wordcraft-evaluation-style';
  const BUTTONS = [BUTTON_1, BUTTON_2, BUTTON_3, BUTTON_4, BUTTON_5].slice(0, MAX_ENABLED);
  const busy = new WeakSet();
  let scheduled = false;
  let observer;
  let resizeObserver;
  let currentAnchor = null;
  let stateTimer;
  let transactionInProgress = false;
  let allowNativeClick = false;

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const unique = (items) => [...new Set(items.filter(Boolean))];
  const queryConfigured = (selectors) => unique(selectors.flatMap((s) => {
    try { return [...document.querySelectorAll(s)]; } catch { return []; }
  }));

  function accessibleText(el) {
    return clean([el.getAttribute('aria-label'), el.getAttribute('title'), el.innerText, el.textContent]
      .filter(Boolean).join(' ')).toLowerCase();
  }

  function visible(el) {
    if (!(el instanceof Element)) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width >= 28 && r.height >= 28 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0;
  }

  function chooseNative(selectors, pattern, other) {
    const explicit = queryConfigured(selectors).filter(visible);
    if (explicit.length === 1) return explicit[0];
    const candidates = [...document.querySelectorAll('button,[role="button"]')].filter(visible).filter((el) => {
      const t = accessibleText(el);
      return pattern.test(t) && !other.test(t);
    });
    const viewportBottom = innerHeight;
    const bottomCandidates = candidates.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom >= viewportBottom - 190 && r.top <= viewportBottom;
    });
    return bottomCandidates.length === 1 ? bottomCandidates[0] : null;
  }

  function getNativePair() {
    if ([...document.querySelectorAll('.UiCardForm,[role="dialog"]')].some(visible)) return null;
    const fail = chooseNative(NATIVE_FAIL_SELECTORS, /\b(again|fail|forgot|incorrect|nope)\b/i, /\b(good|pass|easy|remember|correct)\b/i);
    const pass = chooseNative(NATIVE_PASS_SELECTORS, /\b(good|pass|easy|remember|correct)\b/i, /\b(again|fail|forgot|incorrect|nope)\b/i);
    if (!fail || !pass || fail === pass) return null;
    const a = fail.getBoundingClientRect();
    const b = pass.getBoundingClientRect();
    if (Math.abs(a.top - b.top) > 36 || Math.abs(a.left - b.left) < 20) return null;
    return { fail, pass };
  }

  function detectLanguage() {
    if (SUPPORTED_LANGUAGES.includes(LANGUAGE_OVERRIDE)) return LANGUAGE_OVERRIDE;
    // Migaku's document language describes its English UI. Read the language
    // from the target vocabulary first, or multilingual cards are misrouted.
    const visibleLanguageElements = (elements) => elements.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const preferred = visibleLanguageElements(queryConfigured(CARD_LANGUAGE_SELECTORS));
    const allDeclared = visibleLanguageElements([...document.querySelectorAll('[lang],[data-language],[data-lang]')]);
    for (const el of preferred.concat(allDeclared)) {
      const r = el.getBoundingClientRect();
      const code = clean([el.getAttribute('lang'), el.getAttribute('data-language'), el.getAttribute('data-lang')].join(' ')).toLowerCase();
      const found = code.match(/(?:^|\b)(yue|en|fr|de|it|ja|ko|zh|pt|es|vi)(?:-[a-z0-9]+)?(?:\b|$)/);
      if (found && SUPPORTED_LANGUAGES.includes(found[1])) return found[1];
    }
    const scope = document.querySelector('[data-card], [class*="card-content"], main') || document.body;
    const text = (scope.innerText || '').slice(0, 5000);
    if (/[ぁ-ゖァ-ヺ]/u.test(text)) return 'ja';
    // Han characters alone cannot distinguish Cantonese from Mandarin;
    // Latin text alone cannot safely identify the other listed languages.
    // document.documentElement.lang is only a last resort on non-card pages.
    // On a review card it is Migaku's UI locale, not the card language.
    const pageCode = clean(document.documentElement.lang).toLowerCase().split('-')[0];
    return getNativePair() ? null : (SUPPORTED_LANGUAGES.includes(pageCode) ? pageCode : null);
  }

  function configuredButtons(language) {
    if (!language) return [];
    return BUTTONS.flatMap((b) => {
      if (!b || b.enabled !== true || !Array.isArray(b.languages) || !b.languages.includes(language)) return [];
      const resolved = { ...b, label: b.labels?.[language] ?? b.label, key: b.keys?.[language] ?? b.key };
      return typeof resolved.label === 'string' && resolved.label.trim() && /^[a-z][a-z0-9_]{0,47}$/i.test(resolved.key || '') && ['pass', 'fail'].includes(resolved.action) ? [resolved] : [];
    });
  }

  function readMarkedNotes(value) {
    const text = String(value ?? '');
    const rows = text.split(/\r?\n/);
    const indices = rows.map((row, i) => row.startsWith(EVAL_PREFIX) ? i : -1).filter((i) => i >= 0);
    if (!indices.length) return { counters: {}, present: false, rows };
    if (indices.length !== 1) throw new Error('More than one Wordcraft evaluation row exists. Notes were left unchanged.');
    let counters;
    try { counters = JSON.parse(rows[indices[0]].slice(EVAL_PREFIX.length)); } catch { throw new Error('Evaluation JSON is invalid. Notes were left unchanged.'); }
    if (!counters || Array.isArray(counters) || typeof counters !== 'object' || Object.values(counters).some((n) => !Number.isSafeInteger(n) || n < 0)) {
      throw new Error('Evaluation JSON must contain non-negative integer counters. Notes were left unchanged.');
    }
    return { counters, present: true, rows, rowIndex: indices[0] };
  }

  function writeMarkedNotes(value, key) {
    const { counters, present, rows, rowIndex } = readMarkedNotes(value);
    counters[key] = (counters[key] || 0) + 1;
    const row = `${EVAL_PREFIX}${JSON.stringify(counters)}`;
    if (present) rows[rowIndex] = row;
    else rows.push(row);
    return rows.join('\n');
  }

  function labelFor(el) {
    const labelledBy = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const parentLabel = el.closest('label');
    return clean([el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('name'),
      el.getAttribute('data-field-name'), labelledBy?.innerText, parentLabel?.innerText].filter(Boolean).join(' ')).toLowerCase();
  }

  function notesEditor() {
    const explicit = queryConfigured(NOTES_FIELD_SELECTORS).filter(visible);
    if (explicit.length === 1) return explicit[0];
    if (explicit.length > 1) return null;
    const editors = [...document.querySelectorAll('textarea,input,[contenteditable="true"]')].filter(visible)
      .filter((el) => /\bnotes?\b/.test(labelFor(el)));
    return editors.length === 1 ? editors[0] : null;
  }

  function saveButton(field) {
    const form = field.closest('.UiCardForm');
    const explicit = queryConfigured(NOTES_SAVE_SELECTORS).filter((el) => !form || el.closest('.UiCardForm') === form);
    if (explicit.length === 1) return explicit[0];
    const scope = field.closest('form') || field.closest('[role="dialog"]') || field.parentElement?.parentElement?.parentElement;
    if (!scope) return null;
    const buttons = [...scope.querySelectorAll('button,[role="button"]')].filter(visible).filter((el) => /\b(save|update|done)\b/i.test(accessibleText(el)));
    return buttons.length === 1 ? buttons[0] : null;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function waitFor(getter, timeout = 6000) {
    const endAt = Date.now() + timeout;
    while (Date.now() < endAt) {
      const value = getter();
      if (value) return value;
      await sleep(100);
    }
    return null;
  }

  function setEditorCounter(field, key) {
    const previous = field.innerText || '';
    const next = writeMarkedNotes(previous, key);
    const nextRow = next.split(/\r?\n/).find((row) => row.startsWith(EVAL_PREFIX));
    const tree = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    const markerNodes = [];
    while (tree.nextNode()) if (tree.currentNode.nodeValue.startsWith(EVAL_PREFIX)) markerNodes.push(tree.currentNode);
    if (markerNodes.length > 1) throw new Error('Multiple Wordcraft evaluation rows found. Notes were left unchanged.');
    field.focus();
    const selection = getSelection();
    const range = document.createRange();
    if (markerNodes.length === 1) {
      range.selectNodeContents(markerNodes[0]);
    } else {
      range.selectNodeContents(field);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    if (markerNodes.length === 0 && previous.trim()) document.execCommand('insertParagraph');
    document.execCommand('insertText', false, nextRow);
    if (!field.innerText.includes(nextRow)) {
      // Fallback is limited to the new row. It leaves existing rich-text nodes
      // intact and relies on TipTap's DOM observer to accept the added block.
      if (!markerNodes.length) {
        const row = document.createElement('p');
        row.textContent = nextRow;
        field.append(row);
      } else {
        markerNodes[0].nodeValue = nextRow;
      }
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: nextRow }));
    }
    field.blur();
    if (!field.innerText.includes(nextRow)) throw new Error('Migaku Notes editor did not accept the evaluation data.');
    return nextRow;
  }

  function reportError(message) {
    document.getElementById('wordcraft-evaluation-error')?.remove();
    const error = document.createElement('div');
    error.id = 'wordcraft-evaluation-error';
    error.setAttribute('role', 'alert');
    error.textContent = message;
    Object.assign(error.style, { position: 'fixed', left: '50%', bottom: '22px', transform: 'translateX(-50%)', zIndex: '15', maxWidth: 'min(520px, calc(100vw - 24px))', padding: '10px 14px', border: '1px solid #db718a', borderRadius: '8px', background: '#40263e', color: '#ffd0da', fontFamily: 'inherit', fontSize: '14px', fontWeight: '500', lineHeight: '1.35' });
    document.body.append(error);
    setTimeout(() => error.remove(), 6500);
  }

  function nativeClickGuard(event) {
    if (!transactionInProgress || allowNativeClick) return;
    const target = event.target instanceof Element ? event.target.closest(`${NATIVE_FAIL_SELECTORS.join(',')},${NATIVE_PASS_SELECTORS.join(',')}`) : null;
    if (target) { event.preventDefault(); event.stopImmediatePropagation(); }
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${ROOT_ID}{position:fixed;inset:0;z-index:8;pointer-events:none;font:inherit;color:#e6dbff}
      #${ROOT_ID} .wc-eval-group{position:fixed;display:flex;align-items:center;gap:9px;pointer-events:none}
      #${ROOT_ID} .wc-eval-button{pointer-events:auto;box-sizing:border-box;height:46px;min-width:80px;max-width:160px;padding:0 15px;border:1px solid #7864b3;border-radius:13px;background:#25233f;color:#e6dbff;font-family:inherit;font-size:14px;font-weight:600;line-height:1.15;white-space:normal;cursor:pointer;transition:background-color 120ms,border-color 120ms,transform 120ms}
      #${ROOT_ID} .wc-eval-button:hover{background:#393052;border-color:#ab90ed}
      #${ROOT_ID} .wc-eval-button:active{background:#49346c;transform:scale(.98)}
      #${ROOT_ID} .wc-eval-button:focus-visible{outline:2px solid #e6dbff;outline-offset:3px}
      #${ROOT_ID} .wc-eval-button[aria-busy="true"]{cursor:progress;opacity:.85}
      #${ROOT_ID} .wc-eval-feedback{position:fixed;max-width:240px;padding:7px 10px;border:1px solid #db718a;border-radius:8px;background:#40263e;color:#ffd0da;font-size:13px;pointer-events:none}
      #${ROOT_ID} .wc-eval-feedback[data-state="saving"]{border-color:#7864b3;background:#25233f;color:#e6dbff}
      #${ROOT_ID} .wc-eval-mobile{position:fixed;display:flex;justify-content:center;align-content:center;align-items:center;flex-wrap:wrap;gap:8px;pointer-events:none;padding:0 8px}
      #${ROOT_ID} .wc-eval-mobile .wc-eval-button{pointer-events:auto}
      #${ROOT_ID}[hidden],#${ROOT_ID} .wc-eval-feedback[hidden],#${ROOT_ID} .wc-eval-group[hidden],#${ROOT_ID} .wc-eval-mobile[hidden]{display:none!important}
      @media(prefers-reduced-motion:reduce){#${ROOT_ID} .wc-eval-button{transition:none}}
    `;
    document.head.append(style);
  }

  function makeRoot() {
    let root = document.getElementById(ROOT_ID);
    if (root) return root;
    root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('aria-label', 'Wordcraft evaluation controls');
    root.hidden = true;
    root.innerHTML = '<div class="wc-eval-group wc-eval-left"></div><div class="wc-eval-group wc-eval-right"></div><div class="wc-eval-mobile" hidden></div><div class="wc-eval-feedback" role="status" aria-live="polite" hidden></div>';
    // Migaku replaces card-body contents during some SPA transitions. Keeping
    // this fixed overlay on <html> prevents those renders from dropping it.
    document.documentElement.append(root);
    return root;
  }

  function removeRoot() {
    document.getElementById(ROOT_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = null;
    currentAnchor = null;
  }

  function showFeedback(root, message) {
    const feedback = root.querySelector('.wc-eval-feedback');
    feedback.textContent = message;
    feedback.hidden = false;
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => { feedback.hidden = true; }, 5000);
  }

  async function recordAndGrade(button, config, nativePair, root) {
    if (busy.has(root) || transactionInProgress) return;
    busy.add(root);
    transactionInProgress = true;
    document.addEventListener('click', nativeClickGuard, true);
    const all = [...root.querySelectorAll('button')];
    const original = button.textContent;
    all.forEach((b) => { b.disabled = true; });
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Saving…';
    const progress = root.querySelector('.wc-eval-feedback');
    progress.dataset.state = 'saving';
    progress.textContent = 'Saving evaluation…';
    progress.hidden = false;
    try {
      const editButton = queryConfigured(EDIT_CARD_SELECTORS).filter(visible);
      if (editButton.length !== 1) throw new Error('Migaku Edit control unavailable or ambiguous. No Notes change or grade was made.');
      editButton[0].click();
      const field = await waitFor(notesEditor);
      if (!field) throw new Error('Migaku Notes editor did not open. No grade was sent.');
      const nextRow = setEditorCounter(field, config.key);
      const save = await waitFor(() => saveButton(field));
      if (!save || save.disabled || save.getAttribute('aria-disabled') === 'true') {
        throw new Error('Migaku did not enable Save for the Notes update. No grade was sent.');
      }
      save.scrollIntoView({ block: 'end', behavior: 'instant' });
      await sleep(80);
      save.click();
      // Grade only after the editor closes and Migaku restores the native pair.
      const savedPair = await waitFor(() => !notesEditor() && getNativePair());
      if (!savedPair) {
        throw new Error(`Could not confirm the Notes save (${nextRow}). No grade was sent; inspect the open card editor before retrying.`);
      }
      button.textContent = 'Saved';
      button.dataset.result = 'saved';
      progress.hidden = true;
      delete progress.dataset.state;
      const native = config.action === 'pass' ? savedPair.pass : savedPair.fail;
      if (!visible(native) || native.disabled || native.getAttribute('aria-disabled') === 'true') {
        throw new Error('Evaluation saved. Native grading control is unavailable.');
      }
      allowNativeClick = true;
      native.click();
    } catch (error) {
      button.textContent = original;
      button.removeAttribute('aria-busy');
      button.dataset.result = 'error';
      delete progress.dataset.state;
      showFeedback(root, error?.message || 'Could not save evaluation. No grade was sent.');
      reportError(error?.message || 'Could not save evaluation. No grade was sent.');
      all.forEach((b) => { b.disabled = false; });
    } finally {
      document.removeEventListener('click', nativeClickGuard, true);
      allowNativeClick = false;
      transactionInProgress = false;
      busy.delete(root);
      if (button.isConnected && button.dataset.result !== 'error') {
        button.removeAttribute('aria-busy');
        setTimeout(() => { if (button.isConnected) { button.textContent = original; delete button.dataset.result; } }, 500);
      }
    }
  }

  function place(root, pair, configs) {
    if (!configs.length) { root.hidden = true; return; }
    injectStyle();
    const failRect = pair.fail.getBoundingClientRect();
    const passRect = pair.pass.getBoundingClientRect();
    const center = (failRect.left + passRect.right) / 2;
    const rowTop = Math.min(failRect.top + failRect.height / 2, passRect.top + passRect.height / 2) - 23;
    const leftCount = Math.ceil(configs.length / 2);
    const left = configs.slice(0, leftCount);
    const right = configs.slice(leftCount);
    const leftGroup = root.querySelector('.wc-eval-left');
    const rightGroup = root.querySelector('.wc-eval-right');
    const render = (group, list) => {
      group.replaceChildren(...list.map((config) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'wc-eval-button';
        b.textContent = config.label.trim();
        b.title = `${config.action === 'fail' ? 'Records this evaluation and fails' : 'Records this evaluation and passes'} the card`;
        b.setAttribute('aria-label', `${config.label}. ${b.title}.`);
        b.dataset.key = config.key;
        b.addEventListener('click', () => recordAndGrade(b, config, pair, root));
        return b;
      }));
    };
    const signature = JSON.stringify(configs);
    if (root._fail !== pair.fail || root._pass !== pair.pass || root._signature !== signature) {
      render(leftGroup, left);
      render(rightGroup, right);
      render(root.querySelector('.wc-eval-mobile'), configs);
      root._fail = pair.fail;
      root._pass = pair.pass;
      root._signature = signature;
    }
    leftGroup.style.top = rightGroup.style.top = `${Math.max(0, rowTop)}px`;
    leftGroup.style.left = 'auto';
    leftGroup.style.right = `${innerWidth - failRect.left + 16}px`;
    leftGroup.style.flexDirection = 'row';
    rightGroup.style.left = `${passRect.right + 16}px`;
    rightGroup.style.right = 'auto';
    rightGroup.style.flexDirection = 'row';
    root.hidden = false;
    const mobileGroup = root.querySelector('.wc-eval-mobile');
    const measuredWidth = (group) => {
      const wasHidden = group.hidden;
      group.hidden = false;
      const width = group.scrollWidth;
      group.hidden = wasHidden;
      return width;
    };
    const leftFits = measuredWidth(leftGroup) + 16 <= failRect.left;
    const rightFits = measuredWidth(rightGroup) + 16 <= innerWidth - passRect.right;
    if (leftFits && rightFits) {
      leftGroup.hidden = false;
      rightGroup.hidden = false;
      mobileGroup.hidden = true;
    } else {
      leftGroup.hidden = true;
      rightGroup.hidden = true;
      mobileGroup.hidden = false;
      mobileGroup.style.left = '12px';
      mobileGroup.style.width = `${Math.max(160, innerWidth - 24)}px`;
      mobileGroup.style.maxWidth = `${Math.max(160, innerWidth - 24)}px`;
      mobileGroup.style.visibility = 'hidden';
      const h = mobileGroup.getBoundingClientRect().height;
      mobileGroup.style.top = `${Math.max(0, Math.min(failRect.top, passRect.top) - h - 10)}px`;
      mobileGroup.style.visibility = '';
    }
    const feedback = root.querySelector('.wc-eval-feedback');
    feedback.style.left = `${Math.max(8, center - 120)}px`;
    feedback.style.bottom = `${Math.max(8, innerHeight - Math.min(failRect.top, passRect.top) + 54)}px`;
  }

  function reconcile() {
    scheduled = false;
    const pair = getNativePair();
    const language = detectLanguage();
    const configs = configuredButtons(language);
    document.documentElement?.setAttribute('data-wordcraft-evaluation-state', `pair:${Boolean(pair)};language:${language || 'unknown'};buttons:${configs.length}`);
    if ((!pair || !configs.length) && transactionInProgress) {
      // Keep the in-flight control alive while the Migaku Notes editor is open.
      // Removing the root here used to make a click look like it did nothing.
      const root = document.getElementById(ROOT_ID);
      if (root) {
        root.hidden = false;
        const status = root.querySelector('.wc-eval-feedback');
        status.dataset.state = 'saving';
        status.textContent = 'Saving evaluation…';
        status.hidden = false;
        return;
      }
    }
    if (!pair || !configs.length) {
      removeRoot();
      return;
    }
    const root = makeRoot();
    if (currentAnchor !== pair.fail || !resizeObserver) {
      if (resizeObserver) resizeObserver.disconnect();
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(pair.fail);
      resizeObserver.observe(pair.pass);
      currentAnchor = pair.fail;
    }
    place(root, pair, configs);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      try { reconcile(); }
      catch (error) {
        scheduled = false;
        document.documentElement?.setAttribute('data-wordcraft-evaluation-error', String(error?.message || error).slice(0, 160));
        console.error('[Wordcraft evaluation buttons] Reconcile failed', error);
      }
    });
  }

  // Pure helpers are exposed only for local test harnesses; no card data or
  // credentials are exposed on window.
  if (location.hostname === '127.0.0.1' && location.search.includes('wordcraft-test=1')) {
    Object.defineProperty(window, '__wordcraftEvaluationTest', { value: Object.freeze({ readMarkedNotes, writeMarkedNotes }) });
  }

  observer = new MutationObserver((records) => {
    const pageChanged = records.some((record) => {
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      return !target || !(target.id === ROOT_ID || target.closest(`#${ROOT_ID}`) || target.id === STYLE_ID);
    });
    if (pageChanged) schedule();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'title', 'disabled', 'aria-disabled', 'class', 'style'] });
  addEventListener('popstate', schedule, { passive: true });
  addEventListener('hashchange', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('scroll', schedule, { passive: true, capture: true });
  schedule();
})();
