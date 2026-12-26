// Fills the contact buttons on each world page from js/config.js.
(() => {
  'use strict';
  const cfg = window.MEMORIA_CONFIG || {};

  const ig = document.getElementById('ig-link');
  if (ig && cfg.contactUrl) ig.href = cfg.contactUrl;

  const o = cfg.offer;
  const actions = document.querySelector('.world-actions');
  if (o && actions) {
    const save = o.was - o.now;
    const box = document.createElement('div');
    box.className = 'offer';

    const tag = document.createElement('span');
    tag.className = 'offer-tag';
    tag.textContent = o.tag;

    const was = document.createElement('s');
    was.className = 'offer-was';
    was.textContent = `${o.was} ${o.currency}`;

    const now = document.createElement('strong');
    now.className = 'offer-now';
    now.textContent = `${o.now} ${o.currency}`;

    const saveTag = document.createElement('span');
    saveTag.className = 'offer-save';
    saveTag.textContent = `Save ${save} ${o.currency}`;

    box.append(tag, was, now, saveTag);
    actions.before(box);
  }

  const tt = document.getElementById('tt-link');
  if (tt) {
    if (cfg.tiktokUrl) {
      tt.href = cfg.tiktokUrl;
      tt.hidden = false;
    } else {
      tt.hidden = true;
    }
  }
})();
