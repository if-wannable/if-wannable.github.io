/* 豆瓣评论点赞 · 书签脚本
 * 用法：在豆瓣页面（www.douban.com 或 m.douban.com）上点书签。
 * 参数从地址 hash 读取：#dblike=<tid>:<cid1>,<cid2>,...（share 页面会自动带上）
 * 用当前浏览器登录的豆瓣账号点赞，不依赖任何服务端授权。
 */
(function () {
  function getToast() {
    var old = document.getElementById('db-like-toast');
    if (old) old.remove();
    var box = document.createElement('div');
    box.id = 'db-like-toast';
    box.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:2147483647;'
      + 'background:#fff;color:#2f5a3a;border:1px solid #cfe3d2;border-radius:12px;padding:12px 18px;'
      + 'box-shadow:0 10px 30px rgba(60,92,70,.2);font:14px/1.6 -apple-system,"PingFang SC",sans-serif;'
      + 'max-width:86vw;white-space:pre-wrap;';
    document.body.appendChild(box);
    return box;
  }
  function showToast(text, ok, keep) {
    var box = getToast();
    box.textContent = text;
    box.style.color = ok ? '#2f5a3a' : '#a33';
    box.style.borderColor = ok ? '#cfe3d2' : '#eccaca';
    if (!keep) setTimeout(function () { if (box.parentNode) box.remove(); }, 4500);
  }
  function getCk() {
    var parts = (document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].trim().split('=');
      if (kv[0] === 'ck') return kv.slice(1).join('=').trim().replace(/^"|"$/g, '');
    }
    return '';
  }
  // 支持两种链接：
  //   1) ?comment_id=cid1,cid2 （简化形式，tid 从路径取）
  //   2) #dblike=<tid>:cid1,cid2 （旧格式，兼容）
  var tid = (function () {
    var tm = /\/topic\/(\d+)/.exec(location.pathname + location.search);
    return tm ? tm[1] : '';
  })();
  var cidRaw = '';
  var m = /[#&]dblike=(\d+):([\d,]+)/.exec(location.hash || '');
  if (m) { tid = tid || m[1]; cidRaw = m[2]; }
  if (!cidRaw) {
    var cm = /[?&]comment_id=([\d,]+)/.exec(location.search || '');
    if (cm) cidRaw = cm[1];
  }
  if (!tid || !cidRaw) {
    showToast('缺少点赞参数。请从分享链接重新打开帖子再点书签。', false);
    return;
  }
  var cids = cidRaw.split(',').map(function (x) { return (x || '').replace(/\D/g, ''); }).filter(Boolean);
  if (!cids.length) {
    showToast('缺少评论 id。', false);
    return;
  }
  var ck = getCk();
  if (!ck) {
    showToast('请先登录豆瓣，再点书签点赞。', false);
    return;
  }
  var done = 0, failed = 0, failMsgs = [];
  function likeOne(cid) {
    return fetch('https://www.douban.com/j/group/topic/' + tid + '/add_comment_reaction', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'cid=' + encodeURIComponent(cid) + '&reaction_type=1&ck=' + encodeURIComponent(ck),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.r === 0) { done++; }
      else {
        failed++;
        var msg = (j && (j.msg || j.localized_message)) || JSON.stringify(j || {});
        if (failMsgs.indexOf(msg) < 0) failMsgs.push(msg);
      }
      showToast('正在点赞 ' + (done + failed) + ' / ' + cids.length + '\n成功 ' + done + '，失败 ' + failed, failed === 0, true);
    }).catch(function (e) {
      failed++;
      var msg = (e && e.message) || String(e);
      if (failMsgs.indexOf(msg) < 0) failMsgs.push(msg);
      showToast('正在点赞 ' + (done + failed) + ' / ' + cids.length + '\n成功 ' + done + '，失败 ' + failed, false, true);
    });
  }
  (async function () {
    showToast('开始点赞，共 ' + cids.length + ' 条…', true, true);
    for (var i = 0; i < cids.length; i++) {
      await likeOne(cids[i]);
      if (i < cids.length - 1) await new Promise(function (r) { setTimeout(r, 900); });
    }
    var tail = failed ? '\n失败原因：' + failMsgs.join('；') : '';
    showToast('点赞完成：成功 ' + done + ' / ' + cids.length + (failed ? '，失败 ' + failed : '') + tail, failed === 0, false);
  })();
})();
