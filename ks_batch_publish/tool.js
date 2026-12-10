/* 快手图文批量发布 - bookmarklet 注入脚本
 * 在 cp.kuaishou.com 已登录页面运行；不接受外部 cookie，全程复用当前浏览器登录态。
 * 通过驱动官方页面（合成拖拽上传 + 填文案 + 点发布）完成，不直接调私有接口。
 */
(function () {
  'use strict';

  // 防止重复注入：再次点击书签则关闭面板并终止
  var OLD = document.getElementById('ks-batch-panel');
  if (OLD) {
    try { window.__KS_BATCH_STOP__ = true; } catch (e) {}
    OLD.remove();
    return;
  }
  window.__KS_BATCH_STOP__ = false;

  // 固定文案：用户不可修改，发布时始终使用此内容
  var FIXED_CAPTION = '#星光大赏 #2026星光大赏 #贺峻霖';

  var HOST = location.hostname;
  if (!/(^|\.)kuaishou\.com$/.test(HOST)) {
    alert('请在快手创作平台（cp.kuaishou.com）已登录页面使用本工具。');
    return;
  }

  // ---------- 网络拦截：记录发布/验证接口的真实结果 ----------
  // 仅在当前注入时挂一次，记录最近一次 publish/submit 的返回。
  window.__KS_LAST_PUBLISH__ = null;
  window.__KS_LAST_VERIFY__ = null;
  (function hookNet() {
    if (window.__KS_NET_HOOKED__) return;
    window.__KS_NET_HOOKED__ = true;

    function isPublish(u) { return /\/atlas\/pc\/publish\/submit/.test(u); }
    function isVerify(u) { return /(verify|captcha|security|challenge|passport|risk)/i.test(u) && /kuaishou\.com/.test(u); }

    function record(kind, url, text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) {}
      if (kind === 'publish') {
        window.__KS_LAST_PUBLISH__ = { t: Date.now(), url: url, data: data, raw: (text || '').slice(0, 300) };
      } else {
        window.__KS_LAST_VERIFY__ = { t: Date.now(), url: url, data: data, raw: (text || '').slice(0, 300) };
      }
    }

    // hook fetch
    var _fetch = window.fetch;
    if (_fetch) {
      window.fetch = function () {
        var args = arguments;
        var url = (typeof args[0] === 'string') ? args[0] : (args[0] && args[0].url) || '';
        return _fetch.apply(this, args).then(function (resp) {
          try {
            var u = url || (resp && resp.url) || '';
            if (isPublish(u) || isVerify(u)) {
              var clone = resp.clone();
              clone.text().then(function (txt) { record(isPublish(u) ? 'publish' : 'verify', u, txt); }).catch(function () {});
            }
          } catch (e) {}
          return resp;
        });
      };
    }

    // hook XHR
    var _open = XMLHttpRequest.prototype.open;
    var _send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__ks_url = url;
      return _open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var xhr = this;
      try {
        xhr.addEventListener('load', function () {
          try {
            var u = xhr.__ks_url || xhr.responseURL || '';
            if (isPublish(u) || isVerify(u)) {
              record(isPublish(u) ? 'publish' : 'verify', u, xhr.responseText);
            }
          } catch (e) {}
        });
      } catch (e) {}
      return _send.apply(this, arguments);
    };
  })();

  // ---------- 工具函数 ----------
  function sleep(ms) {
    return new Promise(function (res) {
      var t = 0, step = 200;
      var iv = setInterval(function () {
        if (window.__KS_BATCH_STOP__ || (t += step) >= ms) {
          clearInterval(iv); res();
        }
      }, step);
    });
  }
  function nowShort() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function waitFor(fn, timeout, interval) {
    timeout = timeout || 30000; interval = interval || 300;
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      (function tick() {
        if (window.__KS_BATCH_STOP__) return reject(new Error('已停止'));
        var v;
        try { v = fn(); } catch (e) { v = null; }
        if (v) return resolve(v);
        if (Date.now() - start > timeout) return reject(new Error('等待超时'));
        setTimeout(tick, interval);
      })();
    });
  }
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
  }
  function findByText(re, root) {
    root = root || document;
    var all = root.querySelectorAll('a,button,div,span,li,[role=button]');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var t = (el.innerText || '').trim();
      if (t && re.test(t) && visible(el)) return el;
    }
    return null;
  }
  function exactText(txt, tags) {
    var all = document.querySelectorAll(tags || 'div,span,button,a,li');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if ((el.innerText || '').trim() === txt && visible(el)) return el;
    }
    return null;
  }

  // ---------- 面板 ----------
  var panel = document.createElement('div');
  panel.id = 'ks-batch-panel';
  panel.style.cssText = [
    'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));',
    'background:#ffffff;border:1px solid #e6e8ec;border-radius:14px;',
    'box-shadow:0 10px 34px rgba(0,0,0,.18);font:13px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;',
    'color:#2b2f36;overflow:hidden;max-height:calc(100vh - 24px);display:flex;flex-direction:column;'
  ].join('');
  panel.innerHTML = [
    '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#ff2d55;color:#fff;">',
    '  <b style="font-size:13px;">快手图文批量发布</b>',
    '  <span id="ks-close" style="cursor:pointer;font-weight:700;padding:0 4px;">✕</span>',
    '</div>',
    '<div style="padding:12px 14px;overflow-y:auto;">',
    '  <label style="display:block;font-size:12px;color:#6b7280;margin-bottom:4px;">作品描述 / 文案（固定，不可修改）</label>',
    '  <textarea id="ks-caption" readonly style="width:100%;box-sizing:border-box;height:64px;resize:none;border:1px solid #d8dbe0;border-radius:8px;padding:8px;font:13px/1.5 inherit;outline:none;background:#f5f6f8;color:#4b5563;cursor:not-allowed;">#星光大赏 #2026星光大赏 #贺峻霖</textarea>',
    '  <label style="display:block;font-size:12px;color:#6b7280;margin:10px 0 4px;">图片（可多选，按顺序每轮轮换 1 张；手机端可选相册图片）</label>',
    '  <input id="ks-files" type="file" accept="image/*" multiple style="width:100%;font-size:12px;" />',
    '  <div id="ks-filelist" style="font-size:11px;color:#9aa0a8;margin-top:4px;">未选择图片</div>',
    '  <div style="display:flex;gap:10px;margin-top:10px;">',
    '    <div style="flex:1;"><label style="display:block;font-size:12px;color:#6b7280;margin-bottom:4px;">发布次数</label>',
    '      <input id="ks-times" type="number" min="1" value="1" style="width:100%;box-sizing:border-box;border:1px solid #d8dbe0;border-radius:8px;padding:7px;font:13px inherit;" /></div>',
    '    <div style="flex:1;"><label style="display:block;font-size:12px;color:#6b7280;margin-bottom:4px;">基础间隔(秒)</label>',
    '      <input id="ks-interval" type="number" min="1" value="8" style="width:100%;box-sizing:border-box;border:1px solid #d8dbe0;border-radius:8px;padding:7px;font:13px inherit;" /></div>',
    '    <div style="flex:1;"><label style="display:block;font-size:12px;color:#6b7280;margin-bottom:4px;">浮动范围(±秒)</label>',
    '      <input id="ks-jitter" type="number" min="0" value="2" style="width:100%;box-sizing:border-box;border:1px solid #d8dbe0;border-radius:8px;padding:7px;font:13px inherit;" /></div>',
    '  </div>',
    '  <div style="display:flex;gap:10px;margin-top:12px;">',
    '    <button id="ks-start" style="flex:1;padding:9px;border:0;border-radius:9px;background:#ff2d55;color:#fff;font-weight:700;cursor:pointer;">开始发布</button>',
    '    <button id="ks-stop" style="flex:1;padding:9px;border:1px solid #d8dbe0;border-radius:9px;background:#fff;color:#2b2f36;cursor:pointer;" disabled>停止</button>',
    '  </div>',
    '  <div id="ks-log" style="margin-top:10px;max-height:150px;overflow:auto;background:#f7f8fa;border-radius:8px;padding:8px;font-size:12px;color:#4b5563;white-space:pre-wrap;line-height:1.55;">就绪，请先确认已在快手登录、并停留在创作平台。</div>',
    '</div>'
  ].join('');
  document.body.appendChild(panel);

  var $ = function (id) { return document.getElementById(id); };
  $('ks-caption').value = FIXED_CAPTION;
  var logEl = $('ks-log');
  function log(msg) {
    var line = '[' + nowShort() + '] ' + msg;
    logEl.textContent += '\n' + line;
    logEl.scrollTop = logEl.scrollHeight;
  }
  function setRunning(r) {
    $('ks-start').disabled = r;
    $('ks-stop').disabled = !r;
    $('ks-start').style.opacity = r ? '.5' : '1';
  }

  var files = [];
  $('ks-files').addEventListener('change', function (e) {
    files = Array.prototype.slice.call(e.target.files || []);
    $('ks-filelist').textContent = files.length
      ? ('已选 ' + files.length + ' 张：' + files.map(function (f) { return f.name; }).join('、'))
      : '未选择图片';
  });
  $('ks-close').addEventListener('click', function () {
    window.__KS_BATCH_STOP__ = true;
    panel.remove();
  });
  $('ks-stop').addEventListener('click', function () {
    window.__KS_BATCH_STOP__ = true;
    log('已请求停止...');
  });

  // ---------- 页面操作 ----------
  // 精确找到可点击的"上传图文"标签（ant-tabs-tab-btn 优先）
  function findTuwenTab() {
    // 1) 优先 antd tabs 的按钮
    var btns = document.querySelectorAll('.ant-tabs-tab-btn, .ant-tabs-tab');
    for (var i = 0; i < btns.length; i++) {
      if ((btns[i].innerText || '').trim() === '上传图文' && visible(btns[i])) return btns[i];
    }
    // 2) 兜底：文本精确为"上传图文"且可见的最小元素
    var all = document.querySelectorAll('div,span,li,a,button');
    var best = null;
    for (var j = 0; j < all.length; j++) {
      var el = all[j];
      if ((el.innerText || '').trim() !== '上传图文') continue;
      if (!visible(el)) continue;
      if (!best || el.getBoundingClientRect().width < best.getBoundingClientRect().width) best = el;
    }
    return best;
  }

  function hasTuwenDropArea() {
    var body = document.body.innerText || '';
    return body.indexOf('拖拽图片到此或点击上传') >= 0;
  }
  // 是否处于"已上传图片的图文编辑态"（没有空上传区，但出现了编辑表单）
  function inEditorState() {
    var body = document.body.innerText || '';
    var hasEditor = body.indexOf('作品描述') >= 0 && body.indexOf('发布设置') >= 0;
    var hasPublish = !!document.querySelector('div._button-primary_3a3lq_60');
    return hasEditor && hasPublish && !hasTuwenDropArea();
  }

  // 等待"图文空上传区"出现；期间每轮检测弹窗（上限/验证），命中立即抛出明确原因
  async function waitDropAreaOrBlocker(timeout) {
    timeout = timeout || 8000;
    var start = Date.now();
    while (Date.now() - start < timeout) {
      if (window.__KS_BATCH_STOP__) throw new Error('已停止');
      checkModalBlocker();
      if (hasTuwenDropArea()) return true;
      await sleep(300);
    }
    return false;
  }

  async function ensurePublishTab() {
    // 已经处于干净的图文上传区，直接返回
    if (hasTuwenDropArea()) return true;

    // 处于"图文编辑态"（已选图/已填文案）：清空重来，回到干净上传区
    if (inEditorState()) {
      log('   检测到已在图文编辑页，先清空以重新上传…');
      // 精确找"清空并重新上传"的最小可点击元素
      var clearBtn = null;
      var cands = document.querySelectorAll('div,span,button,a');
      for (var ci = 0; ci < cands.length; ci++) {
        var ce = cands[ci];
        if ((ce.innerText || '').trim() !== '清空并重新上传' || !visible(ce)) continue;
        if (!clearBtn || ce.getBoundingClientRect().width < clearBtn.getBoundingClientRect().width) clearBtn = ce;
      }
      if (clearBtn) {
        clearBtn.click();
        // 轮询等待弹窗出现（上限/验证），最多 5 秒
        var modalStart = Date.now();
        while (Date.now() - modalStart < 5000) {
          await sleep(300);
          checkModalBlocker();
        }
        // 普通确认框
        var confirm = findByText(/^确定$|^确 认$/);
        if (confirm) { confirm.click(); await sleep(800); }
        checkModalBlocker();
      }
      // 等回到空上传区（期间检测弹窗，命中即明确报错）
      if (await waitDropAreaOrBlocker(6000)) return true;
    }

    // 已在发布页但停在"上传视频"标签：点"上传图文"切换
    var tab = findTuwenTab();
    if (!tab) {
      var nav = findByText(/^发布作品$/);
      if (nav) { nav.click(); await sleep(1500); }
      await waitFor(function () { return findTuwenTab(); }, 15000);
      tab = findTuwenTab();
    }
    if (!tab) throw new Error('未找到「上传图文」入口，请确认已进入发布页');

    var clickTarget = tab;
    if (tab.classList && tab.classList.contains('ant-tabs-tab')) {
      var inner = tab.querySelector('.ant-tabs-tab-btn');
      if (inner) clickTarget = inner;
    }
    clickTarget.click();
    await sleep(700);

    if (await waitDropAreaOrBlocker(8000)) return true;
    try { clickTarget.click(); } catch (e2) {}
    if (await waitDropAreaOrBlocker(8000)) return true;
    throw new Error('未能进入图文上传区（页面可能异常或已被限制）。请刷新发布页后重试。');
  }

  function fileToDataUrlBlob(file) { return file; }

  function uploadStarted() {
    // 上传已开始的任一信号：上传中提示 / 出现缩略图 / 已切到编辑表单
    var body = document.body.innerText || '';
    if (/上传中|正在上传|处理中/.test(body)) return true;
    if (thumbCount() > 0) return true;
    if (body.indexOf('作品描述') >= 0 && body.indexOf('发布设置') >= 0) return true;
    return false;
  }

  async function dropOnce(file) {
    // 只挑"最内层"的 drag 区域派发一次，避免在多个祖先容器上重复 drop 触发多份上传
    var cands = [];
    var all = document.querySelectorAll('section,div');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var t = el.innerText || '';
      if (t.indexOf('拖拽图片到此或点击上传') < 0) continue;
      if (!visible(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 100) continue;
      cands.push({ el: el, area: r.width * r.height, depth: (function (n) { var d = 0; while (n) { d++; n = n.parentElement; } return d; })(el) });
    }
    if (!cands.length) return false;
    // 取最深（最内层）的那个，drop 会冒泡到它自己的监听器
    cands.sort(function (a, b) { return b.depth - a.depth; });
    var target = cands[0].el;

    var dt = new DataTransfer();
    dt.items.add(new File([file], file.name, { type: file.type || 'image/png' }));
    var types = ['dragenter', 'dragover', 'drop'];
    for (var j = 0; j < types.length; j++) {
      try {
        target.dispatchEvent(new DragEvent(types[j], { bubbles: true, cancelable: true, dataTransfer: dt }));
      } catch (e) {}
    }
    await sleep(900);
    return uploadStarted();
  }

  async function dropImage(file) {
    // 只在"完全没开始"时才重试，避免重复上传
    for (var attempt = 1; attempt <= 3; attempt++) {
      if (uploadStarted()) return true;
      if (await dropOnce(file)) return true;
      log('   上传未触发，重试 ' + attempt + '/3...');
      await sleep(1000);
    }
    throw new Error('图片上传未触发（合成拖拽未命中），请手动点一次「上传图片」后再重试');
  }

  function isUploading() {
    return /上传中|正在上传|处理中/.test(document.body.innerText || '');
  }
  // 上传真正"完成"的判定：编辑器已出现图片且不再处于上传中，并拿到可用缩略图/图片
  function uploadDone() {
    var body = document.body.innerText || '';
    var hasEditor = body.indexOf('作品描述') >= 0 && body.indexOf('发布设置') >= 0;
    if (!hasEditor) return false;
    if (/上传中|正在上传|处理中/.test(body)) return false;
    return thumbCount() >= 1;
  }
  // 识别"卡住/失败"信号（上传进度为 0%、失败提示、上限提示等）
  function uploadStuckOrFailed() {
    var body = document.body.innerText || '';
    if (/上传失败|重新上传失败|超出|已达.*上限|发布已达上限|操作过于频繁|请稍后重试/.test(body)) return true;
    // 进度一直是 0%、且出现"重新上传"按钮，通常表示卡死
    if (/上传中\s*0\/\d/.test(body) && /重新上传/.test(body)) return true;
    return false;
  }
  function thumbCount() {
    var imgs = document.querySelectorAll('img');
    var n = 0;
    for (var i = 0; i < imgs.length; i++) {
      var r = imgs[i].getBoundingClientRect();
      var src = imgs[i].src || '';
      if (r.width > 60 && r.height > 60 && src && src.indexOf('data:') !== 0) n++;
    }
    return n;
  }

  async function waitUploadReady(timeout, file) {
    timeout = timeout || 90000;
    var start = Date.now();
    var lastRetry = 0;
    var stuckSince = 0;
    while (Date.now() - start < timeout) {
      if (window.__KS_BATCH_STOP__) throw new Error('已停止');
      if (uploadDone()) return true;

      // 弹窗阻断（上传上限/验证）——命中立即明确报错
      checkModalBlocker();

      var elapsed = Date.now() - start;

      // 失败/上限/卡死信号：连续出现超过 6 秒即明确报错，不再干等到超时
      if (uploadStuckOrFailed()) {
        if (!stuckSince) stuckSince = elapsed;
        if (elapsed - stuckSince > 6000) {
          throw new Error('图片上传卡住或被拒绝（可能：图片过大、当日发布已达上限、或网络异常）。请检查后在右键面板重试');
        }
      } else {
        stuckSince = 0;
      }

      // 自愈：若完全没开始上传（无编辑器且无上传中），补触发一次
      if (file && !uploadStarted() && elapsed > 8000 && elapsed - lastRetry > 8000) {
        lastRetry = elapsed;
        try { log('   上传仍未开始，自动补触发…'); await dropOnce(file); } catch (e) {}
      }
      await sleep(500);
    }
    throw new Error('等待图片上传完成超时（90秒）');
  }

  function findCaptionEditor() {
    var eds = document.querySelectorAll('[contenteditable=true]');
    for (var i = 0; i < eds.length; i++) {
      var r = eds[i].getBoundingClientRect();
      if (r.width > 200 && r.height > 40) return eds[i];
    }
    return eds[0] || null;
  }

  async function fillCaption(caption) {
    var ed = findCaptionEditor();
    if (!ed) throw new Error('未找到文案输入框');
    ed.focus();
    ed.click();
    await sleep(150);
    // 清空
    try {
      var sel = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(ed);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete', false, null);
    } catch (e) {}
    // 逐段输入，触发话题识别
    var tokens = caption.match(/#[^\s#]+|\s+|[^#\s]+/g) || [caption];
    for (var i = 0; i < tokens.length; i++) {
      if (window.__KS_BATCH_STOP__) throw new Error('已停止');
      document.execCommand('insertText', false, tokens[i]);
      await sleep(tokens[i].charAt(0) === '#' ? 500 : 120);
    }
    // 关闭话题下拉
    try { ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) {}
    await sleep(400);
    var got = (ed.innerText || '').trim();
    return got;
  }

  function findPublishButton() {
    // 优先带 button 类、文本精确为"发布"
    var all = document.querySelectorAll('div,button,a,span');
    var best = null;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var t = (el.innerText || '').trim();
      if (t !== '发布') continue;
      if (!visible(el)) continue;
      var cls = (el.className || '').toString();
      var r = el.getBoundingClientRect();
      if (/button/i.test(cls) && r.width > 40) return el;
      if (!best || r.width > best.getBoundingClientRect().width) best = el;
    }
    return best;
  }

  // 解析发布结果：成功 / 明确失败原因 / 需要验证
  function describePublishFailure(rec) {
    if (!rec || !rec.data) return null;
    var data = rec.data;
    var code = data.result;
    var msg = (data.message || '').toString();
    if (code === 1) return { ok: true, msg: msg || '成功' };
    // 常见明确原因
    if (/额度|上限|次数/.test(msg) || code === 10001) {
      return { ok: false, reason: '当日发布额度已用完（作品发布额度不足）。请次日再试，或减少发布次数。', code: code, msg: msg };
    }
    if (/验证|扫码|安全|风控|captcha|verify/i.test(msg) || /verify|captcha|security|challenge/i.test(rec.url || '')) {
      return { ok: false, reason: '需要扫码/安全验证。请到页面手动完成验证后，再重新点开始。', code: code, msg: msg };
    }
    if (/频繁|稍后|重试|限流/.test(msg)) {
      return { ok: false, reason: '操作过于频繁或被限流，请稍后再试。', code: code, msg: msg };
    }
    return { ok: false, reason: '发布失败：' + (msg || ('返回码 ' + code)), code: code, msg: msg };
  }

  // 从页面文案里找失败/验证信号（接口没抓到时的兜底）
  // 检测可见弹窗中的阻断信息（上传上限/发布上限/需验证等），命中则抛出明确原因
  function checkModalBlocker() {
    var modals = document.querySelectorAll('[class*=modal],[class*=Modal],[class*=dialog],[class*=Dialog],[class*=confirm],[class*=Confirm],[class*=ant-modal]');
    var texts = [];
    for (var i = 0; i < modals.length; i++) {
      var el = modals[i];
      var r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        var t = (el.innerText || '').trim();
        if (t) texts.push(t);
      }
    }
    var joined = texts.join(' | ');
    if (!joined) return;
    if (/上传.*上限|发布.*上限|已达今日|额度不足|作品发布额度/.test(joined)) {
      throw new Error('当日发布/上传额度已达上限（页面提示："' + (joined.match(/[^|\n]*(上限|额度)[^|\n]*/) || [joined.slice(0, 40)])[0].trim() + '"）。请次日再试。');
    }
    if (/验证|扫码|安全|风控/.test(joined)) {
      throw new Error('需要扫码/安全验证，请在页面手动完成后重试。');
    }
  }

  function scanPageState() {
    var body = document.body.innerText || '';
    var hasVerify = !!document.querySelector('iframe[src*="verify"], iframe[src*="captcha"], [class*=verify],[class*=captcha],[class*=Verify]');
    var toastLines = [];
    var nodes = document.querySelectorAll('[class*=toast],[class*=Toast],[class*=message],[class*=Message],[class*=notice],[class*=Notice]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        var t = (el.innerText || '').trim();
        if (t && t.length < 120) toastLines.push(t);
      }
    }
    var joined = toastLines.join(' | ');
    return { body: body, hasVerify: hasVerify, toast: joined };
  }

  async function publishOnce(file, caption) {
    log('→ 进入图文上传');
    await ensurePublishTab();
    log('→ 注入图片：' + file.name);
    await dropImage(file);
    await waitUploadReady(90000, file);
    log('→ 图片上传完成，填写文案');
    var got = await fillCaption(caption);
    log('   文案：' + got);
    if (thumbCount() < 1) throw new Error('发布前未检测到图片，已中止本次');

    log('→ 点击发布');
    window.__KS_LAST_PUBLISH__ = null;
    window.__KS_LAST_VERIFY__ = null;
    var btn = await waitFor(function () { return findPublishButton(); }, 10000);
    btn.click();

    // 等待三类结果之一：跳转成功 / 接口返回 / 页面失败或验证信号
    var start = Date.now();
    var settle = null;
    while (Date.now() - start < 30000) {
      if (window.__KS_BATCH_STOP__) throw new Error('已停止');

      // 1) 成功跳转
      if (/article\/manage\/video/.test(location.href)) {
        log('✓ 本次发布已提交（已跳转作品管理）');
        return;
      }

      // 2) 接口结果
      var rec = window.__KS_LAST_PUBLISH__;
      if (rec && rec.data) {
        var d = describePublishFailure(rec);
        if (d && d.ok) {
          log('✓ 本次发布已提交');
          return;
        }
        if (d && !d.ok) {
          throw new Error(d.reason);
        }
      }

      // 3) 验证弹层
      checkModalBlocker();
      var st = scanPageState();
      if (st.hasVerify || (window.__KS_LAST_VERIFY__ && window.__KS_LAST_VERIFY__.data)) {
        throw new Error('需要扫码/安全验证。请在页面完成验证后，再重新点「开始发布」。');
      }
      // 4) 页面 toast 明确失败
      if (/发布失败|额度不足|额度已|超出|已达.*上限|验证|频繁|稍后重试/.test(st.toast)) {
        var reason = st.toast.match(/[^|]*(?:失败|额度|上限|验证|频繁|稍后)[^|]*/);
        throw new Error('发布失败：' + (reason ? reason[0].trim() : st.toast.slice(0, 60)));
      }

      await sleep(600);
    }
    throw new Error('发布无响应（30秒未跳转、未收到结果）。可能网络异常或页面卡住，请检查页面后重试。');
  }

  // ---------- 主流程 ----------
  function isLoadFailed() {
    var body = document.body.innerText || '';
    return /应用加载失败|请刷新重试/.test(body);
  }

  // 判断当前页面是否"脏/异常"
  function pageNeedsReload() {
    if (isLoadFailed()) return true;
    if (inEditorState()) return true;
    var hasTab = !!findTuwenTab();
    if (!hasTuwenDropArea() && !hasTab && (document.body.innerText || '').indexOf('作品描述') < 0) return true;
    return false;
  }

  // 用"点首页 → 发布作品 → 切图文"重置 SPA 状态（等价于用户手动刷新，但不丢脚本/面板）
  async function softResetToPublish() {
    log('   页面状态异常，正在自愈（首页→发布作品）…');
    // 1) 点侧边栏"首页"
    var home = findByText(/^首页$/);
    if (home) { home.click(); await sleep(1500); }
    // 2) 回"发布作品"
    var nav = findByText(/^发布作品$/);
    if (nav) { nav.click(); await sleep(1800); }
    // 3) 切到"上传图文"
    try { await ensurePublishTab(); } catch (e) {}
    return hasTuwenDropArea();
  }

  async function run() {
    var caption = FIXED_CAPTION;
    var times = parseInt($('ks-times').value, 10);
    var interval = parseInt($('ks-interval').value, 10);
    var jitter = parseInt($('ks-jitter').value, 10);
    if (!caption) { alert('请填写作品描述/文案'); return; }
    if (!files.length) { alert('请至少选择一张图片'); return; }
    if (!times || times < 1) { alert('发布次数需 ≥ 1'); return; }
    if (isNaN(interval) || interval < 1) interval = 10;
    if (isNaN(jitter) || jitter < 0) jitter = 0;

    function randDelay() {
      var lo = Math.max(1, interval - jitter);
      var hi = Math.max(1, interval + jitter);
      return lo + Math.random() * (hi - lo);
    }

    function stopWithLoadFail(done) {
      setRunning(false);
      log('✗ 页面提示「应用加载失败，请刷新重试」，此时页面已卡死无法点击。');
      log('   请手动刷新页面（Cmd+Shift+R / Ctrl+Shift+R），刷新后重新点书签再点开始。');
      log('   已完成 ' + done + ' 次，刷新后可继续发布剩余的。');
    }

    setRunning(true);
    window.__KS_BATCH_STOP__ = false;
    log('开始：共 ' + times + ' 次，间隔 ' + interval + '±' + jitter + ' 秒（' + Math.max(1, interval - jitter) + '~' + Math.max(1, interval + jitter) + 's 随机）');
    var ok = 0, fail = 0;
    for (var n = 0; n < times; n++) {
      if (window.__KS_BATCH_STOP__) break;

      // 1) 应用加载失败：页面卡死、点不动 → 立即提示刷新并停止
      if (isLoadFailed()) {
        stopWithLoadFail(ok);
        return;
      }

      // 2) 编辑态卡住（侧边栏还能点）：用首页→发布作品软重置
      if (inEditorState()) {
        await softResetToPublish();
        if (isLoadFailed()) { stopWithLoadFail(ok); return; }
      }

      var file = files[n % files.length];
      try {
        await publishOnce(file, caption);
        ok++;
        log('进度 ' + (n + 1) + '/' + times + ' 成功');
      } catch (e) {
        fail++;
        var emsg = (e && e.message) ? e.message : String(e);
        log('✗ 第 ' + (n + 1) + ' 次失败：' + emsg);
      }

      // 本轮结束后若已「应用加载失败」，立即提示刷新并停止
      if (isLoadFailed()) {
        stopWithLoadFail(ok);
        return;
      }

      if (n < times - 1 && !window.__KS_BATCH_STOP__) {
        var wait = randDelay();
        log('等待 ' + wait.toFixed(1) + ' 秒...');
        await sleep(Math.round(wait * 1000));
        try {
          var nav = findByText(/^发布作品$/);
          if (nav) { nav.click(); await sleep(1200); }
        } catch (e) {}
      }
    }
    setRunning(false);
    log('结束：成功 ' + ok + '，失败 ' + fail + (window.__KS_BATCH_STOP__ ? '（已手动停止）' : ''));
  }

  $('ks-start').addEventListener('click', function () { run(); });
})();
