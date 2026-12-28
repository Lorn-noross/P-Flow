# Orbite : l'Europe vue de 2 100 km, calculée (vraie courbure, vraie atmosphère, vraies villes, vraies étoiles). Voir prep.py.
# En clair, l'espace ne peut pas être noir (textes sombres dessus) : c'est le seul écart avec la réalité.
import os,subprocess,sys,json,numpy as np,cv2
W,H=780,1688; D=np.pi/180; Y,X=np.mgrid[0:H,0:W].astype(np.float32); x=X/2; y=Y/2
def rendu(W,H,S,cam,sun,nu,nom='e.f32'):
    subprocess.run(['./terre',nom,str(W),str(H),str(S)]+[str(q) for q in (*cam,*sun,nu)],check=True,stderr=subprocess.DEVNULL); return np.fromfile(nom,np.float32).reshape(H,W,9)
def etoiles(cam,sun,ra_sol=90):
    la,lo,al,az,fov,ly=cam; la,lo,az,fov=la*D,lo*D,az*D,fov*D; R=6371; up=np.array([np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)]); est=np.array([-np.sin(lo),np.cos(lo),0]); nord=np.cross(up,est)
    f=W/2/np.tan(fov/2); nl=np.arcsin(R/(R+al)); th=nl-np.arctan((H/2-ly*H)/f); d=nord*np.cos(az)+est*np.sin(az); fw=-up*np.cos(th)+d*np.sin(th); ri=np.cross(fw,up); ri/=np.linalg.norm(ri); ha=np.cross(ri,fw); s=np.zeros((H,W,3),np.float32)
    for e in json.load(open('src/d3-celestial-d/package/data/stars.6.json'))['features']:
        ra,de=e['geometry']['coordinates']; m=e['properties']['mag']; bv=float(e['properties'].get('bv') or .6); l=(ra-ra_sol+sun[1])*D; de*=D; v=np.array([np.cos(de)*np.cos(l),np.cos(de)*np.sin(l),np.sin(de)]); z=v@fw
        if z<=.05: continue
        px=W/2+f*(v@ri)/z; py=H/2-f*(v@ha)/z
        if 3<px<W-3 and 3<py<H*.42:
            b=2.4*10**(-.4*(m-1.2)*.62); c=np.array([1+.25*(bv-.6),1,1-.35*(bv-.6)]); r=1.15 if m<2.2 else .85; i0,j0=int(py),int(px)
            for i in range(i0-3,i0+4):
                for j in range(j0-3,j0+4): s[i,j]+=(b*c*np.exp(-((i+.5-py)**2+(j+.5-px)**2)/(2*r*r))).astype(np.float32)
    return s
def bl(a,s): return cv2.GaussianBlur(a,(0,0),s)
def nuit(cam,sun,ex=9.,nu=.35):
    I=rendu(W,H,2,cam,sun,nu); alt=I[...,7]; sol=alt<0; atm=I[...,:3]*ex; atm=atm*np.array([.80,.95,1.25],np.float32); L=I[...,6]; L=np.clip(L*1.35-bl(L,2.2)*.35,0,None)
    air=np.exp(-((alt-92)/7)**2)*.05+np.where((alt>0)&(alt<92),.014,0)                       # lueur naturelle du ciel, vers 90 km
    terre=I[...,8:9]*np.array([.030,.050,.095],np.float32)*.95
    l=L[...,None]**1.25; ville=l*np.array([1.,.60,.26],np.float32)*1.25+np.clip(L-.5,0,None)[...,None]*np.array([.6,.75,.75],np.float32); ville=ville+bl(ville,3)*.55+bl(ville,14)*.45
    ville=ville*(1-.62*np.clip((y-352)/40,0,1))[...,None]; terre=terre*(1-.35*np.clip((y-600)/200,0,1))[...,None]      # sous les cartes, les villes baissent pour laisser lire
    o=terre+ville+atm+air[...,None]*np.array([.55,1.,.42],np.float32); o+=etoiles(cam,sun)*np.clip(1-atm.max(-1,keepdims=True)*3,0,1)*(~sol)[...,None]
    return np.clip(1-np.exp(-o*1.15),0,1)**(1/2.2),I
def hexc(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],np.float32)/255
def jour(cam,sun,ex=11.,nu=.8,pale=('#DCE8F8','#EDF4FD')):
    I=rendu(W,H,2,cam,sun,nu); alt=I[...,7]; sol=np.clip(I[...,8:9]*0+(alt<0)[...,None],0,1).astype(np.float32); sol=cv2.GaussianBlur(sol,(0,0),.7)[...,None]
    g=(I[...,3:6]*2.6+I[...,:3]*ex); g=1-np.exp(-g*1.25); g=np.clip(g,0,1)**(1/2.2)
    t=np.clip(y/290,0,1)[...,None]; ciel=hexc(pale[0])*(1-t)+hexc(pale[1])*t; h=np.clip(alt,0,None)[...,None]; b=np.exp(-h/26); ciel=ciel*(1-b*.55)+np.array([.70,.85,1.],np.float32)*b*.55; b=np.exp(-h/9); ciel=ciel*(1-b*.85)+b*.85
    v=np.clip((y-300)/150,0,1)[...,None]; k=.60-.16*v; g=g*(1-k)+np.array([.86,.92,.98],np.float32)*k      # la brume s'épaissit vers l'horizon
    return ciel*(1-sol)+g*sol,I
def ecrit(o,nom,sombre):
    import importlib.util,sys as s; s.argv=['x']; m=importlib.util.spec_from_file_location('fonds',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','fonds.py')); f=importlib.util.module_from_spec(m); m.loader.exec_module(f)
    o=f.protege(o.astype(np.float32),sombre,f.ZONE2) if sombre else o; o=o+np.random.default_rng(1).normal(0,.004,(H,W,1)); cv2.imwrite('img/'+nom+'.png',(np.clip(o,0,1)[...,::-1]*255+.5).astype(np.uint8))
if __name__=='__main__':
    c=(38,5,2100,0,58,.348); ecrit(nuit(c,(23,-160),6.)[0],'orbite2_dark',True); ecrit(jour(c,(18,-20),6.,.55)[0],'orbite2_light',False)
