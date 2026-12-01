#!/usr/bin/env python3
"""يجمع نسخة المعاينة: تطبيق الويب + الخادم داخل المتصفح بصفحة وحدة تشتغل من أي مسار."""
import re, shutil, sys
from pathlib import Path

WEB = Path(sys.argv[1])      # ناتج expo export
SHIM = Path(sys.argv[2])     # demo-shim.js
OUT = Path(sys.argv[3])
TEMPLATE = Path(__file__).with_name('index.template.html')

if OUT.exists():
    shutil.rmtree(OUT)
shutil.copytree(WEB, OUT)
for junk in ('index.html', 'metadata.json', 'favicon.ico'):
    (OUT / junk).unlink(missing_ok=True)
shutil.copy(SHIM, OUT / 'demo-shim.js')

# خطوط غير مستخدمة بالتطبيق: نشيلها حتى تصغر الصفحة
KEEP_ICONS = ('Ionicons.', 'MaterialCommunityIcons.')
for f in (OUT / 'assets').rglob('*.ttf'):
    if 'vector-icons' in str(f) and not f.name.startswith(KEEP_ICONS):
        f.unlink()
    elif any(w in f.name for w in ('_100Thin', '_200ExtraLight', '_300Light')):
        f.unlink()

# الاستضافة ما تقبل أسماء تبدي بـ _ ولا الأقواس [ ]: نعيد التسمية ونحدّث المراجع
shutil.move(str(OUT / '_expo'), str(OUT / 'bundle'))
jsdir = OUT / 'bundle/static/js/web'
renames = {}
for js in list(jsdir.glob('*.js')):
    new = js.name.replace('[', '_').replace(']', '_')
    if new.startswith('_'):
        new = 'm' + new
    if new != js.name:
        renames[js.name] = new
        js.rename(jsdir / new)
def fix_refs(text):
    for a, b in renames.items():
        text = text.replace('/_expo/static/js/web/' + a, '/bundle/static/js/web/' + b)
    return text.replace('/_expo/static/js/web/', '/bundle/static/js/web/')
for js in jsdir.glob('*.js'):
    js.write_text(fix_refs(js.read_text()))

# المسارات المطلقة (/_expo و /assets) تصير نسبة لمكان الصفحة الحقيقي
LIT = re.compile(r'"(/(?:bundle/static|assets)/[^"\\]*)"')
for js in jsdir.glob('*.js'):
    s = js.read_text()
    s2, n = LIT.subn(lambda m: '(window.__IQB+"' + m.group(1) + '")', s)
    js.write_text(s2)

html = (WEB / 'index.html').read_text()
scripts = [fix_refs(x) for x in re.findall(r'<script src="(/_expo/static/js/web/[^"]+)"', html)]
page = TEMPLATE.read_text().replace('__SCRIPTS__', ','.join('"' + s + '"' for s in scripts))
(OUT / 'index.html').write_text(page)
print('scripts:', len(scripts), 'files:', sum(1 for _ in OUT.rglob('*') if _.is_file()))
