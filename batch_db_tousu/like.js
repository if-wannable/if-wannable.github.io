/* 豆瓣评论点赞 · 书签脚本
 * 用法：在豆瓣页面（www.douban.com 或 m.douban.com）上点书签。
 * 参数从地址 hash 读取：#dblike=<tid>:<cid>（share 页面会自动带上）
 * 用当前浏览器登录的豆瓣账号点赞，不依赖任何服务端授权。
 */
(function () {
  function toast(text, ok) {
    var box = document.createElement('div');
    box.id = 'db-like-toast';
    box.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:2147483647;'
      + 'background:' + (ok ? '#fff' : '#fff5f5') + ';color:' + (ok ? '#2f5a3a' : '#a33') + ';'
      + 'border:1px solid ' + (ok ? '#cfe3d2' : '#eccaca') + ';border-radius:12px;padding:12px 18px;'
      + 'box-shadow:0 10px 30px rgba(60,92,70,.2);font:14px/1.6 -apple-system,"PingFang SC",sans-serif;'
      + 'max-width:86vw;white-space:pre-wrap;';
    box.textContent = text;
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 4500);
  }
  function getCk() {
    var parts = (document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].trim().split('=');
      if (kv[0] === 'ck') return kv.slice(1).join('=').trim().replace(/^"|"$/g, '');
    }
    return '';
  }
  var m = /[#&]dblike=(\d+)[:,](\d+)/.exec(location.hash || '');
  if (!m) {
    toast('缺少点赞参数。请从分享页重新打开帖子链接。', false);
    return;
  }
  var tid = m[1], cid = m[2];
  var ck = getCk();
  if (!ck) {
    toast('请先登录豆瓣，再点书签点赞。', false);
    return;
  }
  toast('正在点赞…', true);
  fetch('https://www.douban.com/j/group/topic/' + tid + '/add_comment_reaction', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'cid=' + encodeURIComponent(cid) + '&reaction_type=1&ck=' + encodeURIComponent(ck),
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.r === 0) toast('点赞成功 ✓', true);
    else toast('点赞失败：' + ((j && (j.msg || j.localized_message)) || JSON.stringify(j || {})), false);
  }).catch(function (e) {
    toast('请求失败：' + (e && e.message || e), false);
  });
})();
