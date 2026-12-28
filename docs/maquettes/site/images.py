# /tmp/site-brut/*.png -> site/img/*.webp (pip install pillow). Montants du site : voir mois.mjs.
import glob, os
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../site/img/'); os.makedirs(D, exist_ok=True)
for f in sorted(glob.glob('/tmp/site-brut/*.png')):
    n = os.path.basename(f)[:-4]; i = Image.open(f).convert('RGBA' if n.split('-')[0] not in ('mois', 'pc', 'j1', 'j20', 'j22', 'j31', *['film%d' % k for k in range(6)]) else 'RGB')
    if (n[0] == 'j' and not n.startswith('j20')) or n.startswith('film'): i = i.crop((0, 0, 780, 1120))
    l = 680 if n.startswith('mois') else 1960 if n.startswith('pc') else 620 if n[0] == 'j' or n.startswith('film') else i.width
    if l != i.width: i = i.resize((l, round(i.height * l / i.width)), Image.LANCZOS)
    i.save(D + n + '.webp', quality=80, method=6)
print(len(glob.glob(D + '*')), 'images,', sum(os.path.getsize(x) for x in glob.glob(D + '*')) // 1024, 'Ko')
