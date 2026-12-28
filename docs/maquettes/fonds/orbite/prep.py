# Vraies images de la Terre -> cartes brutes lues par terre.c. Dans un dossier vide, hors du dépôt :
#   npm pack three-globe && mkdir -p src/tg && tar xzf three-globe-*.tgz -C src/tg     (Blue Marble et Black Marble : NASA, libres, crédit demandé ;
#   nuages : Natural Earth III de Tom Patterson, tirés d'une image de la NASA : licence non écrite sur sa page, à confirmer avant de mettre ce fond dans l'appli)
#   npm pack d3-celestial && mkdir -p src/d3-celestial-d && tar xzf d3-celestial-*.tgz -C src/d3-celestial-d     (étoiles : catalogue Hipparcos, BSD)
# puis : python3 -I prep.py ; gcc -O3 -march=native -ffast-math -o terre terre.c -lm ; python3 orbite.py
# À écrire dans les licences de l'appli le jour où ce fond y entre : « Terre : NASA (Blue Marble, Black Marble) ».
import numpy as np; from PIL import Image
D='src/tg/package/example/'; Image.MAX_IMAGE_PIXELS=None
np.asarray(Image.open(D+'img/earth-blue-marble.jpg').convert('RGB')).tofile('day.raw'); n=np.asarray(Image.open(D+'img/earth-night.jpg').convert('RGB')).astype(np.float32)/255
l=np.clip(n[...,0]-.42*n[...,2]-.03,0,1)/.80; (np.clip(l,0,1)*255).astype(np.uint8).tofile('night.raw')
c=np.asarray(Image.open(D+'clouds/clouds.png').convert('RGBA')); c[...,3].tofile('cloud.raw'); w=np.asarray(Image.open(D+'img/earth-water.png').convert('L').resize((4096,2048))); w.tofile('water.raw')
