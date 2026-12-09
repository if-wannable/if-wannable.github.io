#!/usr/bin/env python3
# 将 tool.js 内联进 index.html，生成自包含离线版书签页。
# 用法：python3 build.py
import io, os, html

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL_PATH = os.path.join(HERE, "tool.js")
OUT_PATH = os.path.join(HERE, "index.html")

with io.open(TOOL_PATH, "r", encoding="utf-8") as f:
    tool = f.read()

# 关键：javascript: 书签会被浏览器压成一行，// 单行注释会注释掉其后全部代码。
# 本脚本已确认：无 http(s):// URL、无字符串内 //，故可安全地逐行在首个 //
# （且不在成对引号内）处截断，删除单行注释。
def comment_safe(src):
    out = []
    for line in src.split("\n"):
        res = line
        i = 0
        in_s = None
        cut = -1
        while i < len(line):
            ch = line[i]
            if in_s:
                if ch == in_s and line[i-1] != "\\":
                    in_s = None
            else:
                if ch == "'" or ch == '"':
                    in_s = ch
                elif ch == "/" and i + 1 < len(line) and line[i+1] == "/":
                    cut = i
                    break
            i += 1
        if cut >= 0:
            res = line[:cut].rstrip()
        out.append(res)
    return "\n".join(out)

tool_safe = comment_safe(tool)

if "</script" in tool_safe.lower():
    raise SystemExit("tool.js 含有 </script，无法安全内联")

TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>快手图文批量发布</title>
<style>
:root {
  --bg: #fef3f4; --card: rgba(255,255,255,.86); --border: #f3d9dd;
  --accent: #ff2d55; --accent-dark: #e62649; --text: #3d3538; --text-dim: #8b8084;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  background: var(--bg); color: var(--text); line-height: 1.7;
  padding: 28px; width: min(640px, calc(100% - 32px)); max-width: 640px;
  margin: 28px auto; background: rgba(255,255,255,.2);
  border: 1px solid rgba(255,255,255,.34); border-radius: 24px;
  box-shadow: 0 8px 24px rgba(255,45,85,.08);
}
h1 { font-size: 1.6rem; margin-bottom: 4px; color: #4a3f43; letter-spacing: .02em; }
.subtitle { color: var(--text-dim); font-size: .85rem; margin-bottom: 28px; }
.card { background: var(--card); border: 1px solid var(--border); border-radius: 18px;
  padding: 22px; margin-bottom: 16px; box-shadow: 0 3px 12px rgba(255,45,85,.06); }
.card h2 { font-size: 1.08rem; margin-bottom: 14px; }
.steps { padding-left: 0; list-style: none; counter-reset: step; }
.steps li { counter-increment: step; padding-left: 36px; position: relative; margin-bottom: 12px; font-size: .92rem; }
.steps li::before { content: counter(step); position: absolute; left: 0; top: 1px;
  width: 24px; height: 24px; background: var(--accent); color: #fff; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; font-size: .78rem; font-weight: 700; }
.bookmarklet { display: inline-block; background: var(--accent); color: #fff !important;
  text-decoration: none; border: 0; font-family: inherit; padding: 10px 24px; border-radius: 8px;
  font-size: .95rem; font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; }
.bookmarklet:hover { background: var(--accent-dark); }
.bookmarklet:active { cursor: grabbing; }
.copy-btn { cursor: pointer; }
.hint { font-size: .8rem; color: var(--text-dim); margin-top: 8px; }
code { background: #fbe9ec; padding: 1px 5px; border-radius: 4px; font-size: .85em; }
.features { list-style: none; }
.features li { position: relative; padding-left: 22px; margin-bottom: 8px; font-size: .9rem; }
.features li::before { content: "•"; position: absolute; left: 6px; color: var(--accent); font-weight: 700; }
a.inline { color: var(--accent); }
</style>
</head>
<body>

<h1>快手图文批量发布</h1>
<p class="subtitle">书签小工具 · 复用当前浏览器登录态 · 无需输入 Cookie · 完全离线自包含</p>

<div class="card">
  <h2>💻 电脑端安装与使用</h2>
  <ol class="steps">
    <li>
      <b>先显示书签栏</b>：按 <b>Cmd+Shift+B</b>（Mac）或 <b>Ctrl+Shift+B</b>（Windows），让浏览器顶部出现书签栏。
    </li>
    <li>
      <b>安装书签</b>：用鼠标按住下面的按钮，<b>拖到浏览器的书签栏</b>后松手。
      <div style="margin-top:8px;"><a class="bookmarklet" id="bk-main" href="javascript:void 0">📤 快手图文批量发布</a></div>
      <div class="hint">松手后书签栏会多出一条「📤 快手图文批量发布」，即安装成功。</div>
    </li>
    <li>
      <b>登录快手</b>：打开 <a class="inline" href="https://cp.kuaishou.com/article/manage/video?status=1&from=publish" target="_blank">快手创作平台</a>，确认右上角是<b>已登录</b>状态。
    </li>
    <li>
      <b>运行工具</b>：在创作平台页面，点击书签栏里的 <b>「📤 快手图文批量发布」</b>，右下角会弹出操作面板。
    </li>
    <li>
      <b>开始发布</b>：在面板里选择图片（可多选，按顺序每轮轮换）、设置<b>发布次数</b>与<b>间隔</b>，点「开始发布」即可。文案已固定，无需填写。
    </li>
  </ol>
</div>

<div class="card">
  <h2>📱 手机端安装与使用</h2>
  <p class="hint" style="margin-bottom:10px">手机无法拖拽安装，也不能保存超长代码书签。用下面的<b>短书签</b>（从线上加载脚本，地址很短，安卓可正常保存）：</p>
  <ol class="steps">
    <li>
      <b>复制短书签地址</b>：点击下面的按钮复制（只有几十个字符）。
      <div style="margin-top:8px;"><button class="bookmarklet copy-btn" id="copy-main" type="button">📋 复制短书签地址</button></div>
    </li>
    <li>
      <b>新建书签</b>：用手机浏览器随便打开一个网页，点「收藏 / 加入书签」，名称填 <b>快手发布</b>。
    </li>
    <li>
      <b>粘贴地址</b>：到收藏夹里<b>编辑刚收藏的这条书签</b>，把「网址 / 地址」整栏删空，粘贴刚复制的地址，保存。
    </li>
    <li>
      <b>登录快手</b>：用手机浏览器打开 <a class="inline" href="https://cp.kuaishou.com/article/manage/video?status=1&from=publish" target="_blank">快手创作平台</a> 并<b>登录</b>（用网页版，不是 App）。
    </li>
    <li>
      <b>运行工具</b>：在创作平台页面点收藏夹里的「快手发布」书签，右下角弹出面板；选择<b>相册图片</b>、设置次数与间隔，点「开始发布」。
    </li>
  </ol>
  <div class="hint">短书签需联网（首次会从线上加载脚本）。若浏览器不允许粘贴 <code>javascript:</code> 开头的地址，可改用 Firefox 或电脑端。</div>
</div>

<script type="text/plain" id="tool-src">__TOOL_SRC__</script>
<script>
(function () {
  // 电脑端：内联完整脚本，完全离线
  var src = document.getElementById('tool-src').textContent;
  var fullCode = 'javascript:' + src;
  var bk = document.getElementById('bk-main');
  if (bk) bk.setAttribute('href', fullCode);

  // 手机端：短加载器，从线上拉取 tool.js（地址短，安卓可保存）
  var shortCode = "javascript:(function(){var s=document.createElement('script');s.src='https://if-wannable.github.io/ks_batch_publish/tool.js?t='+Date.now();s.onload=function(){this.remove()};document.head.appendChild(s);})();";
  var copyCode = shortCode;

  var btn = document.getElementById('copy-main');
  if (btn) btn.addEventListener('click', function () {
    function ok() { btn.textContent = '已复制 ✓ 去新建书签粘贴'; }
    function fail() { btn.textContent = '复制失败，请长按按钮复制'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(copyCode).then(ok, fail);
    } else {
      var ta = document.createElement('textarea');
      ta.value = copyCode; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { fail(); }
      ta.remove();
    }
  });
})();
</script>
</body>
</html>
"""

out = TEMPLATE.replace("__TOOL_SRC__", tool_safe)
with io.open(OUT_PATH, "w", encoding="utf-8") as f:
    f.write(out)
print("built index.html, tool size =", len(tool), "bytes")
