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
  async function ensurePublishTab() {
    // 已在上传页则直接确认图文标签
    var tab = findByText(/^上传图文$/);
    if (!tab) {
      // 尝试通过侧边栏"发布作品"进入
      var nav = findByText(/^发布作品$/);
      if (nav) { nav.click(); await sleep(1500); }
      tab = await waitFor(function () { return findByText(/^上传图文$/); }, 15000);
    }
    tab.click();
    await sleep(600);
    // 确认出现上传区域
    return await waitFor(function () {
      return findByText(/拖拽图片到此或点击上传/);
    }, 15000);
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

  async function publishOnce(file, caption) {
    log('→ 进入图文上传');
    await ensurePublishTab();
    log('→ 注入图片：' + file.name);
    await dropImage(file);
    await waitUploadReady(90000, file);
    log('→ 图片上传完成，填写文案');
    var got = await fillCaption(caption);
    log('   文案：' + got);
    // 发布前二次确认
    if (thumbCount() < 1) throw new Error('发布前未检测到图片，已中止本次');
    log('→ 点击发布');
    var btn = await waitFor(function () { return findPublishButton(); }, 10000);
    btn.click();
    // 等待发布完成：路由跳转 or 成功提示
    await waitFor(function () {
      var u = location.href;
      var body = document.body.innerText || '';
      return /article\/manage\/video/.test(u) || /发布成功|正在审核|审核中/.test(body);
    }, 30000, 500);
    log('✓ 本次发布已提交');
  }

  // ---------- 主流程 ----------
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
      // 在 [interval-jitter, interval+jitter] 内随机，最小 1 秒
      var lo = Math.max(1, interval - jitter);
      var hi = Math.max(1, interval + jitter);
      return lo + Math.random() * (hi - lo);
    }

    setRunning(true);
    window.__KS_BATCH_STOP__ = false;
    log('开始：共 ' + times + ' 次，间隔 ' + interval + '±' + jitter + ' 秒（' + Math.max(1, interval - jitter) + '~' + Math.max(1, interval + jitter) + 's 随机）');
    var ok = 0, fail = 0;
    for (var n = 0; n < times; n++) {
      if (window.__KS_BATCH_STOP__) break;
      var file = files[n % files.length];
      try {
        await publishOnce(file, caption);
        ok++;
        log('进度 ' + (n + 1) + '/' + times + ' 成功');
      } catch (e) {
        fail++;
        log('✗ 第 ' + (n + 1) + ' 次失败：' + (e && e.message ? e.message : e));
      }
      if (n < times - 1 && !window.__KS_BATCH_STOP__) {
        var wait = randDelay();
        log('等待 ' + wait.toFixed(1) + ' 秒...');
        await sleep(Math.round(wait * 1000));
        // 回到发布页准备下一轮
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
