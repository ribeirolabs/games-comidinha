# Junta as capturas de uma pasta em uma imagem só. Uso: python3 ferramentas/mosaico.py capturas/good_900x620 saida.jpg [colunas largura]
import sys, glob
from PIL import Image
d, out, cols, w = sys.argv[1], sys.argv[2], int((sys.argv + [3])[3]) if len(sys.argv) > 3 else 3, int(sys.argv[4]) if len(sys.argv) > 4 else 640
ims = [Image.open(f).convert('RGB') for f in sorted(glob.glob(d + '/*.png'))]
h = round(w * ims[0].height / ims[0].width); o = Image.new('RGB', (cols * w, -(-len(ims) // cols) * h))
for i, m in enumerate(ims): o.paste(m.resize((w, h)), (i % cols * w, i // cols * h))
o.save(out, quality=88)
