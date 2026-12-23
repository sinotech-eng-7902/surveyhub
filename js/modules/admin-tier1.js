/* v2.06 Tier-1 parity with Dining Survey v10.81:
 * 1. Real-time response notification bell + jump-to-response highlight
 * 2. Refined dashboard 4 stat cards (icons, colors, clickable shortcuts)
 * 3. Cross-page links (Members <-> Permissions), permission legend, and 4-step mail guide
 */
(() => {
  'use strict';
  const WINDOW_DAYS = 30;
  const SYSTEM_LIMIT = 200;
  const STORAGE_PREFIX = 'universalSurvey.notifyLastViewed.v1.';

  let rows = [];
  let lastViewedMs = 0;
  let loadedUid = '';
  let subSignature = '';
  let unsubs = [];
  let snapshots = new Map();
  let focusedResponse = null;

  function uid() { return String(currentUser?.uid || ''); }
  function emailOfUser() { return typeof normalizeEmail === 'function' ? normalizeEmail(currentUser?.email || '') : String(currentUser?.email || '').toLowerCase(); }
  function responseTime(r) {
    if (!r) return 0;
    if (typeof r.submittedAt?.toMillis === 'function') return r.submittedAt.toMillis();
    if (r.submittedAt?.seconds) return r.submittedAt.seconds * 1000;
    return Date.parse(r.submittedAtText || '') || 0;
  }
  function formatTime(r) {
    if (r?.submittedAtText) return r.submittedAtText;

    const ms = responseTime(r);
    return ms ? new Date(ms).toLocaleString('zh-TW', { timeZone:'Asia/Taipei',year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '時間未紀錄';
  }
  function eligibleForms() {
    if (typeof accessibleForms !== 'function') return [];
    return accessibleForms().filter(f => f && !f.deleted && (isSystemAdmin || (typeof canManageForm === 'function' && canManageForm(f.id))));
  }
  function loadReadState() {
    const id = uid();
    if (!id || loadedUid === id) return;
    loadedUid = id;
    try {
      const saved = Number(localStorage.getItem(STORAGE_PREFIX + id) || '0');
      lastViewedMs = Number.isFinite(saved) ? saved : 0;
    } catch { lastViewedMs = 0; }
  }
  function saveReadState(ms) {
    const id = uid();
    lastViewedMs = ms;
    if (!id) return;
    try { localStorage.setItem(STORAGE_PREFIX + id, String(ms)); } catch {}
  }
  function rebuildRows() {
    const allowed = new Map(eligibleForms().map(f => [String(f.id), f]));
    const cutoff = Date.now() - Desk210.config().days * 86400000;
    const unique = new Map();
    snapshots.forEach(items => (items || []).forEach(r => { if (r?.id) unique.set(String(r.id), r); }));
    rows = [...unique.values()]
      .filter(r => allowed.has(String(r.formId)) && responseTime(r) >= cutoff)
      .map(r => ({ response: r, form: allowed.get(String(r.formId)), time: responseTime(r) }))
      .sort((a, b) => b.time - a.time);
  }
  function updateBadge() {
    const badge = $('notificationBadgeV206');
    const bell = $('notificationBellV206');
    if (!badge || !bell) return;
    const unread = rows.filter(x => x.time > lastViewedMs).length;
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.hidden = !unread;
    bell.setAttribute('aria-label', unread ? '通知紀錄，' + unread + ' 筆未讀' : '通知紀錄，沒有未讀');
  }
  function renderList(boundary = lastViewedMs) {
    const list = $('notificationListV206');
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = '<div class="notificationEmptyV206"><b>目前沒有通知</b><span>最近 ' + Desk210.config().days + ' 天尚無新的問卷填寫紀錄。</span></div>';
      return;
    }
    list.innerHTML = rows.map((item,index) => {
      const r = item.response, f = item.form, unread = item.time > boundary;
      const actor = !formUsesMemberDatabaseV141(f)?'匿名填寫者':[r.departmentName || r.respondentDepartment, r.memberName || r.respondentName].filter(Boolean).join(' ') || '匿名同仁';
      return '<button class="notificationItemV206' + (unread ? ' unread' : '') + '" type="button" data-index="' + index + '"><strong>' + esc(f.title || '未命名問卷') + '</strong><span>' + esc(actor) + ' 送出了問卷</span><time>' + esc(formatTime(r)) + '</time></button>';
    }).join('');
    list.onclick=e=>{const b=e.target.closest('button[data-index]');if(!b)return;const target=rows[Number(b.dataset.index)]?.response;if(target)openUniversalNotificationV206(target.formId,target.id)};
  }
  function clearSubs() {
    unsubs.splice(0).forEach(fn => { try { fn(); } catch {} });
    snapshots.clear();
    subSignature = '';
  }
  function acceptSnap(key, snap) {
    snapshots.set(key, (snap?.docs || []).map(d => ({ id: d.id, ...d.data() })));
    rebuildRows();
    renderList();
    updateBadge();
  }
  function subscribe() {
    if (!uid() || !isAdmin || typeof col !== 'function') { clearSubs(); return; }
    const list = eligibleForms();
    const sig = uid()+':'+Desk210.config().days+':'+(isSystemAdmin ? 'sys:' : 'mgr:') + list.map(f => f.id).sort().join('|');
    if (sig === subSignature){rebuildRows();renderList();return;}
    clearSubs();
    subSignature = sig;rows=[];renderList();updateBadge();
    if (!list.length) { rows = []; renderList(); updateBadge(); return; }
    const listen = (key, q) => {
      if (!q || typeof q.onSnapshot !== 'function') return;
      try {
        const unsub = q.onSnapshot(
          snap => {if(sig===subSignature)acceptSnap(key, snap)},
          err => console.warn('notification listener skipped', key, err)
        );
        if (typeof unsub === 'function') unsubs.push(unsub);
      } catch (err) { console.warn('notification subscribe failed', key, err); }
    };
    if (isSystemAdmin && window.firebase?.firestore?.Timestamp?.fromDate) {
      const cutoff = new Date(Date.now() - Desk210.config().days * 86400000);
      try {
        const base = col('universalResponses');
        if (typeof base?.where === 'function' && typeof base?.orderBy === 'function') {
          listen('sys-recent', base.where('submittedAt', '>=', firebase.firestore.Timestamp.fromDate(cutoff)).orderBy('submittedAt', 'desc').limit(SYSTEM_LIMIT));
          return;
        }
      } catch {}
    }
    list.forEach(f => {
      try {
        const base = col('universalResponses');
        if (typeof base?.where === 'function') listen(String(f.id), base.where('formId', '==', f.id));
      } catch {}
    });
  }
  function ensureBellUi() {
    const userArea = document.querySelector('#admin .topUserArea');
    if (!userArea || $('notificationBellV206')) return;
    const bell = document.createElement('button');
    bell.id = 'notificationBellV206';
    bell.className = 'notificationBellV206';
    bell.type = 'button';
    bell.setAttribute('aria-expanded', 'false');
    bell.setAttribute('aria-controls', 'notificationPanelV206');
    bell.setAttribute('aria-label', '通知紀錄，沒有未讀');
    bell.title = '通知紀錄';
    bell.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg><span id="notificationBadgeV206" class="notificationBadgeV206" hidden>0</span>';
    bell.onclick = ev => { ev.stopPropagation(); toggleNotificationBellV206(); };
    const wrap = document.createElement('span');
    wrap.className = 'topRealtimeToolsV206';
    wrap.appendChild(bell);
    const anchor = userArea.querySelector('.topUserIcon') || userArea.firstChild;
    userArea.insertBefore(wrap, anchor);

    const panel = document.createElement('aside');
    panel.id = 'notificationPanelV206';
    panel.className = 'notificationPanelV206';
    panel.hidden = true;
    panel.setAttribute('aria-label', '通知紀錄');
    panel.innerHTML = '<div class="notificationHeadV206"><div><h2>通知紀錄</h2><p>最近 ' + Desk210.config().days + ' 天的問卷送出紀錄</p></div><button class="notificationCloseV206" type="button" onclick="closeNotificationBellV206()" aria-label="關閉">×</button></div><div id="notificationListV206" class="notificationListV206"></div>';
    document.body.appendChild(panel);
    renderList();
    updateBadge();
  }
  window.toggleNotificationBellV206 = function () {
    ensureBellUi();
    const panel = $('notificationPanelV206'), bell = $('notificationBellV206');
    if (!panel) return;
    if (!panel.hidden) { closeNotificationBellV206(); return; }
    const boundary = lastViewedMs;
    rebuildRows();renderList(boundary);
    panel.querySelector('p').textContent='最近 '+Desk210.config().days+' 天的問卷送出紀錄';panel.hidden = false;
    bell?.setAttribute('aria-expanded', 'true');
    if(rows.length)saveReadState(Date.now());
    updateBadge();
  };
  window.closeNotificationBellV206 = function () {
    const panel = $('notificationPanelV206');
    if (panel) panel.hidden = true;
    $('notificationBellV206')?.setAttribute('aria-expanded', 'false');
  };
  function highlightFocusedRow(scroll) {
    if (!focusedResponse || String(activeFormId || '') !== String(focusedResponse.formId || '')) return false;
    const sel = '[data-response-id="' + CSS.escape(String(focusedResponse.responseId)) + '"]';
    const row = document.querySelector('#resultsTable ' + sel);
    if (!row) return false;
    document.querySelectorAll('#resultsTable tr.notificationFocusV206').forEach(el => {
      if (el !== row) el.classList.remove('notificationFocusV206', 'notificationFocusEnterV206');
    });
    row.classList.add('notificationFocusV206');
    row.classList.remove('notificationFocusEnterV206');
    void row.offsetWidth;
    row.classList.add('notificationFocusEnterV206');
    if(scroll){const focus=focusedResponse;setTimeout(()=>{if(focusedResponse===focus){focusedResponse=null;row.classList.remove('notificationFocusV206','notificationFocusEnterV206')}},3500)}
    if (scroll) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  window.openUniversalNotificationV206 = async function (formId, responseId) {
    closeNotificationBellV206();
    if(!eligibleForms().some(f=>f.id===formId))return;
    if($('editorPanel').classList.contains('active')&&formDirty){
      if(!await confirmDiscardFormChangesV145())return;
      formDirty=false;
    }
    if (String(activeFormId || '') !== String(formId || '')) {
      if (!await switchActiveFormV178(formId))return;
    }
    if (String(activeFormId || '') !== String(formId || '')) return;
    resultDetailState.search='';resultDetailState.department='';
    $('resultDetailTools')?.remove();
    focusedResponse = { formId: String(formId), responseId: String(responseId) };
    await showPanel('resultsPanel');
    if (typeof setResultViewV170 === 'function') {
      const btn = document.querySelector('#resultViewTabsV170 [data-result-view-v170="details"]');
      setResultViewV170('details', btn || null);
    }
    const search = $('resultSearchInput');
    const dept = $('resultDepartmentFilter');
    if (search?.value) search.value = '';
    if (dept?.value) dept.value = '';
    const f = activeForm();
    if (f && typeof filteredResultResponses === 'function' && typeof setResultDetailPageV192 === 'function') {
      const all = filteredResultResponses(f);
      const idx = all.findIndex(r => String(r.id) === String(responseId));
      if (idx >= 0) {
        const size = typeof resultDetailPageSizeV192 === 'number' ? resultDetailPageSizeV192 : 50;
        setResultDetailPageV192(Math.floor(idx / size) + 1);
      }
    }
    setTimeout(() => {
      if (!highlightFocusedRow(true)) {
        focusedResponse = null;
        if (typeof toast === 'function') toast('這筆填寫資料目前無法顯示，可能已被移除', 'info');
      }
    }, 120);
  };

  /* 2. Refined dashboard 4 stat cards (icons, colors, clickable shortcuts) */
  const METRIC_ICONS = {
    dashResponseCount: {
      cls: 'metricFilled206',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8"></path><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"></path></svg>'
    },
    dashExpectedCount: {
      cls: 'metricTotal206',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>'
    },
    dashCompletionRate: {
      cls: 'metricRate206',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path><path d="M22 12A10 10 0 0 0 12 2v10z"></path></svg>'
    },
    dashMissingCount: {
      cls: 'metricMissing206',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>'
    }
  };
  function decorateDashboardMetrics() {
    const f = typeof activeForm === 'function' ? activeForm() : null;
    const memberMode = !!(f && typeof formUsesMemberDatabaseV141 === 'function' && formUsesMemberDatabaseV141(f));
    Object.entries(METRIC_ICONS).forEach(([id, cfg]) => {
      const val = $(id);
      const card = val?.closest('.metric');
      if (!card) return;
      card.classList.add('metricCard206', cfg.cls);
      if (!card.querySelector('.metricIcon206')) {
        card.insertAdjacentHTML('beforeend', '<span class="metricIcon206" aria-hidden="true">' + cfg.svg + '</span>');
      }
    });
    const respCard = $('dashResponseCount')?.closest('.metric');
    if (respCard) {
      const enabled = !!f;
      respCard.classList.toggle('isClickable206', enabled);
      respCard.setAttribute('role', enabled ? 'button' : 'group');
      respCard.tabIndex = enabled ? 0 : -1;
      respCard.title = enabled ? '查看回覆明細' : '';
      if (!respCard.dataset.clickReady206) {
        respCard.dataset.clickReady206 = '1';
        const go = async () => {
          if (!activeForm()) return;
          await showPanel('resultsPanel');
          if (typeof setResultViewV170 === 'function') {
            const btn = document.querySelector('#resultViewTabsV170 [data-result-view-v170="details"]');
            setResultViewV170('details', btn || null);
          }
        };
        respCard.addEventListener('click', go);
        respCard.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      }
    }
    const missingCard = $('dashMissingCount')?.closest('.metric');
    if (missingCard) {
      const enabled = memberMode;
      missingCard.classList.toggle('isClickable206', enabled);
      missingCard.setAttribute('role', enabled ? 'button' : 'group');
      missingCard.tabIndex = enabled ? 0 : -1;
      missingCard.title = enabled ? '查看未填寫名單' : '';
      if (!missingCard.dataset.clickReady206) {
        missingCard.dataset.clickReady206 = '1';
        const go = async () => {
          const cur = activeForm();
          if (!cur || !formUsesMemberDatabaseV141(cur)) return;
          await showPanel('progressPanel');
          if ($('missingSearchV179')) $('missingSearchV179').value='';
          if ($('tracking200')) $('tracking200').value = 'missing';
          if ($('missingDepartmentFilter')) $('missingDepartmentFilter').value = '';
          if (typeof renderMissingMembers === 'function') renderMissingMembers(activeForm());
        };
        missingCard.addEventListener('click', go);
        missingCard.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      }
    }
  }

  /* 3. Cross-page links, permission legend, and 4-step mail guide */
  function installInformationArchitecture() {
    const membersCard = $('membersPanel')?.querySelector(':scope > .card');
    if (membersCard) {
      let nav = membersCard.querySelector('.adminRelatedNav206');
      if (!nav) {
        nav = document.createElement('nav');
        nav.className = 'adminRelatedNav206';
        nav.setAttribute('aria-label', '相關管理功能');
        nav.innerHTML = '<button type="button" class="adminSectionNavButton206" onclick="showPanel(\'permissionsPanel\');loadFormManagers()">前往問卷權限管理 →</button>';
        membersCard.prepend(nav);
      }
      const canPerm = typeof canManageForm === 'function' && !!activeFormId && canManageForm(activeFormId);
      nav.hidden = !canPerm;
    }

    const permCard = $('permissionsPanel')?.querySelector(':scope > .card');
    if (permCard) {
      let nav = permCard.querySelector('.adminRelatedNav206');
      if (!nav) {
        nav = document.createElement('nav');
        nav.className = 'adminRelatedNav206';
        nav.setAttribute('aria-label', '相關管理功能');
        nav.innerHTML = '<button type="button" class="adminSectionNavButton206" onclick="showPanel(\'membersPanel\')">前往公司人員管理 →</button>';
        permCard.prepend(nav);
      }
      nav.hidden = !isSystemAdmin;

      const formBox = permCard.querySelector('.permissionForm');
      if (formBox && !permCard.querySelector('.permissionLegend206')) {
        formBox.insertAdjacentHTML(
          'beforebegin',
          '<div class="permissionLegend206"><div><b>問卷管理者</b><span>可編輯本問卷內容、調整名單、發送通知及管理填寫結果</span></div><div><b>結果檢視者</b><span>僅可查看統計圖表與匯出填寫結果，不可修改問卷或回覆</span></div></div>'
        );
      }
    }

    const mailMask = $('notificationCenterMaskV194');
    if (mailMask) {
      const composer = mailMask.querySelector('.notificationComposerV194');
      if (composer && !mailMask.querySelector('.mailSteps206')) {
        const steps = document.createElement('ol');
        steps.className = 'mailSteps206';
        steps.setAttribute('aria-label', '信件發送步驟');
        ['選擇類型', '確認收件者', '編輯主旨與內容', '預覽並下載 EML'].forEach((label, idx) => {
          const li = document.createElement('li');
          li.innerHTML = '<span>' + (idx + 1) + '</span><b>' + label + '</b>';
          steps.appendChild(li);
        });
        composer.insertAdjacentElement('beforebegin', steps);
      }
    }
  }

  function refreshAll() {
    if (isAdmin && uid() && Desk210.config().bell && Desk210.mode()!=='viewer' && (isSystemAdmin||eligibleForms().length)) {
      if($('notificationBellV206'))$('notificationBellV206').parentElement.hidden=false;
      ensureBellUi();
      loadReadState();
      subscribe();
      updateBadge();
    } else {
      clear();
    }
    decorateDashboardMetrics();
    installInformationArchitecture();
    if ($('resultsPanel')?.classList.contains('active')) highlightFocusedRow(false);
  }

  document.addEventListener('click', ev => {
    if (!ev.target.closest('#notificationPanelV206,#notificationBellV206')) closeNotificationBellV206();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !$('notificationPanelV206')?.hidden) closeNotificationBellV206();
  });

  if (typeof renderAdmin === 'function') {
    const baseRenderAdmin = renderAdmin;
    renderAdmin = function () {
      const res = baseRenderAdmin.apply(this, arguments);
      setTimeout(refreshAll, 0);
      return res;
    };
  }
  if (typeof renderDashboard === 'function') {
    const baseRenderDashboard = renderDashboard;
    renderDashboard = function () {
      const res = baseRenderDashboard.apply(this, arguments);
      decorateDashboardMetrics();
      return res;
    };
  }
  if (typeof openNotificationCenterV192 === 'function') {
    const baseOpenMail = openNotificationCenterV192;
    openNotificationCenterV192 = function () {
      const res = baseOpenMail.apply(this, arguments);
      setTimeout(installInformationArchitecture, 0);
      return res;
    };
  }
  if (typeof logout === 'function') {
    const baseLogout = logout;
    logout = async function () {
      Desk210.reset();
      clearSubs();
      loadedUid = '';
      rows = [];
      return baseLogout.apply(this, arguments);
    };
  }

  setTimeout(refreshAll, 0);
  function clear(){
    clearSubs();rows=[];loadedUid='';lastViewedMs=0;focusedResponse=null;
    closeNotificationBellV206();
    $('notificationBellV206')?.parentElement.remove();
    $('notificationPanelV206')?.remove();
  }
  window.AdminTier1V206 = { clear, refreshAll, decorateDashboardMetrics, installInformationArchitecture };
})();