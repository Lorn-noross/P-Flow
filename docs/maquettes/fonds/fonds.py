# Fonds proposés le 28/12/2026, dessinés par calcul (aucune image prise ailleurs). 780 x 1688 = écran 390 x 844 en double.
# pip install numpy opencv-python-headless ; python3 fonds.py [noms | teintes] ; images dans img/ (jamais versées).
import os, sys, numpy as np, cv2; os.makedirs('img',exist_ok=True)
W,H=780,1688; rng=np.random.default_rng(17)
Y,X=np.mgrid[0:H,0:W].astype(np.float32); x=X/2; y=Y/2   # en px de l'appli
def hexc(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],np.float32)/255
def mix(a,b,t): t=np.clip(t,0,1)[...,None]; return a*(1-t)+b*t
def ss(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)  # a > b : descend
def grad(stops):  # dégradé vertical, positions en px
    o=np.zeros((H,W,3),np.float32); ys=[s[0] for s in stops]; cs=np.array([hexc(s[1]) for s in stops])
    for c in range(3): o[...,c]=np.interp(y,ys,cs[:,c])
    return o
def blur(a,s):
    f=4 if s>12 else 1
    if f==1: return cv2.GaussianBlur(a,(0,0),s)
    h,w=a.shape[:2]; b=cv2.resize(a,(w//f,h//f),interpolation=cv2.INTER_AREA); return cv2.resize(cv2.GaussianBlur(b,(0,0),s/f),(w,h),interpolation=cv2.INTER_CUBIC)
def noise(px,seed,oct=4,ax=1,ay=1):  # bruit doux
    r=np.random.default_rng(seed); o=np.zeros((H,W),np.float32); amp=1; tot=0
    for k in range(oct):
        s=px/2**k; gw=int(W/2/s*ax)+4; gh=int(H/2/s*ay)+4; g=r.standard_normal((gh,gw)).astype(np.float32)
        mx=(x/s*ax+1).astype(np.float32); my=(y/s*ay+1).astype(np.float32); o+=amp*cv2.remap(g,mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT); tot+=amp*amp; amp*=.5
    return o/np.sqrt(tot)
def lum(o): v=np.clip(o,0,1); v=np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4); return v@np.array([.2126,.7152,.0722],np.float32)
ZONE=ss(38,104,y)*ss(330,262,y)      # bande où l'appli écrit directement sur le fond ; bords très doux, sinon on voit un rectangle
def protege(o,sombre):
    # Petits textes toujours lisibles (4,5 pour 1) : la clarté du dessin est bornée derrière eux, ses formes et sa couleur restent.
    o=np.clip(o,0,1); L=lum(o)
    if sombre: m=.030; k=np.where(L>.012,(.012+(m-.012)*(1-np.exp(-np.clip(L-.012,0,None)/(m-.012))))/np.maximum(L,1e-4),1); q=k**(1/2.2)
    else:
        n=.80; D=1-L; v=1-n; cible=1-v*(1-np.exp(-D/v)); q=np.clip((cible-L)/np.maximum(1-L,1e-3),0,1); q=1-(1-q)**1.25
    if sombre: r=o*q[...,None]
    else: r=o+(1-o)*q[...,None]
    return o*(1-ZONE[...,None])+r*ZONE[...,None]
def fin(o,nom,grain=.006,calme=True):  # un grain très léger évite les bandes dans les dégradés
    o=protege(o,'_dark' in nom) if calme else o; o=o+rng.normal(0,grain,(H,W,1)).astype(np.float32); cv2.imwrite('img/'+nom+'.png',(np.clip(o,0,1)[...,::-1]*255+.5).astype(np.uint8))

def aurore():
    for sombre in (True,False):
        o=grad([(0,'#04101C'),(300,'#071A2B'),(560,'#060D18'),(844,'#04080F')] if sombre else [(0,'#DDEBF7'),(330,'#EAF3F8'),(844,'#F3F6FA')])
        if sombre:
            st=np.zeros((H,W),np.float32); r=np.random.default_rng(4)
            for _ in range(230): cv2.circle(st,(int(r.integers(0,W)),int(r.integers(0,900))),int(r.choice([1,1,1,2])),float(r.uniform(.15,.8)),-1,cv2.LINE_AA)
            o+=blur(st,.8)[...,None]*np.array([.85,.92,1],np.float32)*.75
        A=np.zeros((H,W,3),np.float32); K=np.zeros((H,W),np.float32)
        voiles=[(150,38,.0105,.4,170,1.05,11),(330,44,.0074,2.3,250,.90,23),(96,22,.0150,4.0,95,.6,37)]
        for base,amp,f,ph,haut,force,seed in voiles:
            pli=np.sin(x*f*2*np.pi*.62+ph)*amp+np.sin(x*f*2*np.pi*1.5+ph*2.1)*amp*.34+x*.16-30      # bas du rideau
            bord=base+pli; t=(bord-y)/haut                                                       # 0 au bas, 1 en haut
            ligne=np.random.default_rng(seed).standard_normal(900).astype(np.float32)
            u=x+np.sin(y*.011+ph)*9+pli*.55                                                       # les rayons suivent les plis
            def r1(k,s): return np.interp((u*k)%880,np.arange(900),cv2.GaussianBlur(ligne[None],(0,0),s)[0]*np.sqrt(s*3.5))
            ray=np.clip(.62+.42*r1(1.0,5)+.20*r1(2.1,3),.06,1.7)
            corps=ss(-.035,.05,t)*np.exp(-np.clip(t,0,None)*2.5)*ray*force
            fil=np.exp(-((t-.03)/.035)**2)*ray*.55*force
            v=np.clip(t*1.25,0,1)
            if sombre: c=mix(mix(np.full((H,W,3),hexc('#48F5B5')),hexc('#23B6C8'),v*1.7),hexc('#6C4BE0'),v*1.5-.55)
            else: c=mix(mix(np.full((H,W,3),hexc('#2FC79B')),hexc('#4FB4DA'),v*1.7),hexc('#9C86EE'),v*1.5-.55)
            I=corps*.62+fil*(.55 if sombre else .3); A+=c*I[...,None]; K+=I
        if sombre: o=1-(1-o)*(1-np.clip(A*.74,0,.92))
        else: C=A/np.maximum(K,1e-3)[...,None]; o=mix(o,C,np.clip(K*.66,0,.62))
        fin(o,'aurore_'+('dark' if sombre else 'light'))

def lumiere():
    # Le soleil (ou la lune) passe par une fenêtre et un feuillage, et se pose sur le mur.
    S=np.zeros((H,W),np.float32)
    def P(a,b): return (int((40+a*330+b*-96)*2),int((-70+a*92+b*520)*2))   # repère de la fenêtre projetée
    cols=[(.0,.29),(.345,.635),(.69,.98)]; rows=[(.0,.235),(.275,.51),(.55,.785)]
    for a0,a1 in cols:
        for b0,b1 in rows: cv2.fillConvexPoly(S,np.array([P(a0,b0),P(a1,b0),P(a1,b1),P(a0,b1)]),1.,cv2.LINE_AA)
    S=blur(S,7)
    F=np.zeros((H,W),np.float32); r=np.random.default_rng(9)
    def feuille(cx,cy,l,ang,w=.27):
        t=np.linspace(0,np.pi,18); a=np.concatenate([np.stack([l*(1-np.cos(t))/2,l*w*np.sin(t)**1.25],1),np.stack([l*(1+np.cos(t))/2,-l*w*np.sin(t)**1.25],1)]); c,s=np.cos(ang),np.sin(ang)
        cv2.fillPoly(F,[np.stack([(cx+a[:,0]*c-a[:,1]*s)*2,(cy+a[:,0]*s+a[:,1]*c)*2],1).astype(np.int32)],1.,cv2.LINE_AA)
    for bx,by,ang,n,L in [(410,60,2.70,8,60),(415,250,2.95,7,54),(-24,318,-.36,7,50)]:   # branches
        px,py=bx,by
        for k in range(n):
            ang+=r.normal(0,.05); nx,ny=px+np.cos(ang)*25,py+np.sin(ang)*25; cv2.line(F,(int(px*2),int(py*2)),(int(nx*2),int(ny*2)),1.,3,cv2.LINE_AA)
            for s in (-1,1): feuille(nx,ny,L*(1-.05*k)*r.uniform(.8,1.1),ang+s*r.uniform(.55,.95))
            px,py=nx,ny
    F=.72*blur(F,3.2)+.28*blur(F,13); clair=S*(1-.78*np.clip(F*1.1,0,1))
    for sombre in (True,False):
        o=grad([(0,'#0A0F1D'),(420,'#0B1120'),(844,'#080C16')] if sombre else [(0,'#EFE6D9'),(420,'#F1E9DE'),(844,'#F3EEE6')])
        o*=(1+(noise(2.2,5,2)*.012+noise(120,6,2)*.018))[...,None]
        if sombre: o=1-(1-o)*(1-clair[...,None]*np.array([.20,.285,.50],np.float32)*(1-.35*ss(150,560,y))[...,None])
        else: o=mix(o,hexc('#FFF6E2'),clair*.95)*(1-.055*np.clip(1-clair,0,1)*ss(560,60,y))[...,None]; 
        fin(o,'lumiere_'+('dark' if sombre else 'light'),.005)

def soie():
    # Un drap de satin tiré en biais : quelques grands plis larges, une arête brillante sur chacun.
    n1=noise(330,3,2); n2=noise(260,8,1); d=x*.74+y*.67+n1*70; e=-x*.67+y*.74
    q=d/196*2*np.pi+np.sin(e/210+.8)*1.05+n2*.35
    h=46*np.sin(q)+15*np.sin(2*q+1.1+n1*.8)+5.5*np.sin(3*q+n2*1.6+.4)+7*np.sin(e/118+d/240)
    h=blur(h,4); gy,gx=np.gradient(h,.5); nz=1/np.sqrt(1+gx**2+gy**2); nx,ny=-gx*nz,-gy*nz
    lam=np.clip(nx*-.50+ny*-.58+nz*.64,0,1); sp=np.clip(nx*-.36+ny*-.45+nz*.82,0,1)**34; sp2=np.clip(nx*.40+ny*.30+nz*.86,0,1)**30
    m=np.exp(-(((x-195)/200)**2+((y-178)/105)**2))
    for sombre in (True,False):
        if sombre: o=mix(np.full((H,W,3),hexc('#060917')),hexc('#26367F'),lam**1.9)+sp[...,None]*np.array([.21,.25,.47],np.float32)*(1-.55*m)[...,None]+sp2[...,None]*np.array([.070,.045,.13],np.float32); o=mix(o,hexc('#0A1029'),m*.40); bas=hexc('#070A18')
        else: o=mix(np.full((H,W,3),hexc('#B9C4EE')),hexc('#F3F4FE'),lam**1.05*1.12)+sp[...,None]*.08; o=mix(o,hexc('#EBDDF5'),sp2*.40); o=mix(o,hexc('#EDF0FD'),m*.45); bas=hexc('#EEF1FB')
        fin(mix(o,bas,ss(360,740,y)*.88),'soie_'+('dark' if sombre else 'light'))

def halo(acc=('#7D9BFF','#2F5BE0'),suf=''):
    cx,cy,R=195,193,176; dx,dy=x-cx,y-cy; r=np.sqrt(dx*dx+dy*dy); th=np.arctan2(dy,dx)
    k=.5+.5*np.cos(th+2.15); part=.05+.95*k**2.0            # la lumière tourne autour de l'anneau
    for sombre in (True,False):
        a=hexc(acc[0] if sombre else acc[1])
        o=grad([(0,'#05070F'),(844,'#05070D')] if sombre else [(0,'#EEF2FC'),(844,'#F4F6FB')])
        ext=np.where(r>R,np.exp(-(r-R)/34),0)*part; loin=np.where(r>R,np.exp(-(r-R)/130),0)*part; trait=np.exp(-((r-R)/1.25)**2)*(.10+.90*part); dedans=np.where(r<R,np.exp(-(R-r)/11),0)*part
        if sombre: L=(ext*.52+loin*.34+dedans*.24)[...,None]*a+trait[...,None]*mix(np.full((H,W,3),a),np.ones(3,np.float32),part*.8)*.95; o=1-(1-o)*(1-np.clip(L,0,1))
        else: o=mix(o,a,np.clip(ext*.36+loin*.30+dedans*.13,0,.62)); o=mix(o,a,trait*.62)
        fin(o,'halo_'+('dark' if sombre else 'light')+suf,calme=False)

def papier(acc=None,suf=''):
    # Feuilles découpées et superposées : le trou le plus profond, lisse, est derrière le montant.
    a=acc or ('#0A1330','#233D92','#F4F6FE','#A9BDF6')
    d=np.sqrt(((x-195)/222)**2+((y-196)/186)**2); f=d+noise(150,21,2)*.115+noise(85,22,2)*.035+.07*np.sin(x/64+.7)*ss(80,330,y); N=6
    for sombre in (True,False):
        c0,c1=(hexc(a[0]),hexc(a[1])) if sombre else (hexc(a[2]),hexc(a[3])); o=np.zeros((H,W,3),np.float32)+c0
        for i in range(N):
            t=.70+i*.165+(.02*np.sin(i*2.1)); m=ss(t-.004,t+.004,f+noise(130,40+i,1)*.045)
            k=((i+1)/N)**(1.15 if sombre else 1.5); teinte=c0*(1-k)+c1*k*(.92 if sombre else 1)
            om=np.roll(np.roll(m,14,0),6,1); om[:14]=m[:14]; ombre=.62*blur(om,9)+.38*blur(om,26)
            o=o*(1-(.60 if sombre else .15)*ombre*(1-m))[...,None]                                    # ombre portée sur la feuille d'en dessous
            liser=np.clip(m-np.roll(np.roll(m,-2,0),-1,1),0,1)
            coul=np.zeros((H,W,3),np.float32)+teinte; coul*=(1+noise(1.6,60+i,1)*.012)[...,None]; coul+=liser[...,None]*(.10 if sombre else .16); o=o*(1-m[...,None])+coul*m[...,None]
        bas=hexc(a[0])*.62 if sombre else hexc('#F1F4FC'); o=mix(o,bas,ss(430,800,y)*(.80 if sombre else .72)); fin(o,'papier_'+('dark' if sombre else 'light')+suf,.004,calme=sombre)

def eau():
    # Lumière au fond d'une piscine : de vrais rayons déviés par des vagues, comptés là où ils tombent.
    r=np.random.default_rng(12); n=2600; gx,gy=np.meshgrid(np.linspace(-60,450,n,dtype=np.float32),np.linspace(-60,904,int(n*1.75),dtype=np.float32))
    ox=np.zeros_like(gx); oy=np.zeros_like(gx)
    for i in range(30):
        a=r.uniform(0,2*np.pi); lam=r.uniform(44,120); k=2*np.pi/lam; amp=(lam/100)**1.6*r.uniform(.5,1.1)*.50; p=r.uniform(0,6.28); c=np.cos(k*(gx*np.cos(a)+gy*np.sin(a))+p)*amp*k; ox+=c*np.cos(a); oy+=c*np.sin(a)
    def pose(prof):
        px=((gx+ox*prof)*2).ravel(); py=((gy+oy*prof)*2).ravel(); ok=(px>=0)&(px<W-1)&(py>=0)&(py<H-1)
        return np.bincount((py[ok].astype(np.int64)*W+px[ok].astype(np.int64)),minlength=W*H).reshape(H,W).astype(np.float32)
    dens=n*n*1.75/((510*2)*(964*2)); C=[blur(pose(p)/dens,1.5) for p in (150,156,162)]      # trois profondeurs : léger liseré coloré
    for sombre in (True,False):
        o=grad([(0,'#063247'),(260,'#052537'),(560,'#041521'),(844,'#030C14')] if sombre else [(0,'#BFE6EE'),(320,'#D3EFF3'),(844,'#ECF7F8')])
        L=np.stack([np.clip(c-.70,0,None)**.85 for c in C],-1); L=np.minimum(L,3.2); fade=(1-.72*ss(230,640,y))*(1-.38*np.exp(-(((x-195)/170)**2+((y-190)/75)**2)))
        if sombre: o=1-(1-o)*(1-np.clip(L*np.array([.085,.150,.165],np.float32)*fade[...,None],0,.75))
        else: o=o+np.clip(L*.115,0,.34)*fade[...,None]*np.array([1.,.72,.68],np.float32)
        fin(o,'eau_'+('dark' if sombre else 'light'),.004)

def volcans():
    # Une chaîne de volcans endormis dans la brume, du plus loin au plus près.
    def crete(base,puys,seed,rug):
        xs=np.arange(W)/2; h=np.zeros(W)
        for c,l,a,p in puys: u=np.abs(xs-c)/l; h=np.maximum(h,a*np.clip(1/(1+(u*1.55)**p)-.03,0,None))   # flancs doux, sommet rond
        r=np.random.default_rng(seed); g=np.zeros(W)
        for s,am in ((46,1.),(19,.42),(8,.17),(3,.07)): g+=cv2.GaussianBlur(r.standard_normal((1,W)).astype(np.float32),(0,0),s)[0]*np.sqrt(s*3.5)*am*rug
        return base-h-g
    D=30; plans=[(282,[(86,62,64,2.6),(212,44,36,2.4),(318,70,52,2.5)],1,1.6),(318,[(26,70,48,2.4),(268,62,70,2.9),(360,40,34,2.3)],2,2.0),(362,[(120,84,66,2.6),(226,46,30,2.4),(392,70,58,2.5)],3,2.4),(424,[(40,76,46,2.4),(300,96,60,2.6)],4,3.0),(520,[(170,150,58,2.3)],5,4.0),(640,[(330,170,70,2.3),(20,120,40,2.2)],6,5.)]
    for sombre in (True,False):
        if sombre:
            o=grad([(0,'#070B1F'),(150,'#111A40'),(275,'#33356B'),(350,'#5E4A78'),(420,'#4A3B66')]); st=np.zeros((H,W),np.float32); r=np.random.default_rng(8)
            for _ in range(120): cv2.circle(st,(int(r.integers(0,W)),int(r.integers(0,430))),1,float(r.uniform(.15,.75)),-1,cv2.LINE_AA)
            o+=blur(st,.8)[...,None]*.7*(1-ss(90,230,y))[...,None]; C=['#3C3B70','#2E3163','#222853','#181F42','#101632','#0A0F24']; brume=hexc('#6A5A8C')
        else: o=grad([(0,'#BFD3F2'),(150,'#D6E0F4'),(262,'#F0E6E6'),(345,'#F9DFC9'),(420,'#F1E4E2')]); C=['#C9CDE4','#B4C0DE','#A0B3D6','#C3D1E8','#DCE5F2','#EDF2F9']; brume=hexc('#F6ECEA')
        for i,(b,p,s,g) in enumerate(plans):
            yc=crete(b+D,p,s,g)[None,:]; m=np.clip((y-yc)*2+.5,0,1); prof=np.clip((y-yc)/(78+i*16),0,1); c=mix(np.full((H,W,3),hexc(C[i])),brume if i<4 else hexc(C[i]),prof**1.4*(.55-.10*i if i<4 else 0)); o=o*(1-m[...,None])+c.astype(np.float32)*m[...,None]
        fin(o,'volcans_'+('dark' if sombre else 'light'),.005)

def ciel():
    # Sombre : nuit étoilée et Voie lactée. Clair : le même ciel en plein jour, avec des nuages.
    r=np.random.default_rng(31); o=grad([(0,'#070C1E'),(300,'#0A1128'),(844,'#05070F')]); d=(x*.62-(y-250)*.78)/150+noise(130,51,3)*.28; band=np.exp(-(d*1.05)**2); n=noise(95,52,5); n2=noise(60,53,5)
    gaz=band*np.clip(.62+.34*n,0,1.6)*np.clip(1-1.15*np.exp(-((d+.12)/.26)**2)*np.clip(.55+.5*n2,0,1),.12,1); o=1-(1-o)*(1-np.clip(gaz[...,None]*np.array([.165,.180,.300],np.float32)+ (band*np.clip(n2,0,1)*.07)[...,None]*np.array([.9,.35,.6],np.float32),0,1))
    st=np.zeros((H,W),np.float32); fl=np.zeros((H,W),np.float32)
    for _ in range(5200):
        a,b=int(r.integers(0,W)),int(r.integers(0,H))
        if r.random()<.10+.9*band[b,a]: st[b,a]=max(st[b,a],r.random()**5*1.7+.10)
    for _ in range(46): cv2.circle(fl,(int(r.integers(0,W)),int(r.integers(0,H))),int(r.choice([1,1,2])),float(r.uniform(.5,1)),-1,cv2.LINE_AA)
    e=blur(st,.62)*1.7+blur(fl,.8)+blur(fl,5)*1.6; o=1-(1-o)*(1-np.clip(e[...,None]*np.array([.86,.92,1.],np.float32)*(1-.45*ss(330,760,y))[...,None],0,1)); fin(o,'ciel_dark')
    b=grad([(0,'#9CC4F2'),(300,'#C2DDF8'),(844,'#EAF3FC')]); w1=noise(120,71,4); w2=noise(120,72,4); xx=(x+w1*22).astype(np.float32)*2; yy=(y+w2*14).astype(np.float32)*2
    c=cv2.remap(noise(118,73,6,1,1.9)+.35*noise(40,74,4,1,1.6),xx,yy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); m=ss(-.10,1.05,c+.30*np.sin(y/92+.4)); lum=np.clip(.5+(c-np.roll(blur(c,14),-18,0))*.55,0,1)
    b=mix(b,mix(np.full((H,W,3),hexc('#C9DAF0')),np.ones(3,np.float32),lum*1.25).astype(np.float32),m*.92); b=mix(b,hexc('#EFF5FC'),np.exp(-(((x-195)/185)**2+((y-185)/110)**2))*.42); fin(b,'ciel_light',.004)
T=dict(aurore=aurore,lumiere=lumiere,soie=soie,halo=halo,papier=papier,eau=eau,volcans=volcans,ciel=ciel)
TEINTES={'rose':(('#F08BB4','#C2356F'),('#22091A','#682243','#FDF3F7','#EFB3CB')),'vert':(('#62C98F','#1C7A48'),('#051A0D','#184C32','#F2FAF5','#A3D9BA')),'graphite':(('#AEB6C2','#4A5361'),('#0D1014','#343A45','#F5F6F8','#BFC5CF'))}
if sys.argv[1:]==['teintes']:
    for k,(h,p) in TEINTES.items(): halo(h,'_'+k); papier(p,'_'+k)
    sys.exit()
if __name__=='__main__':
    for k in (sys.argv[1:] or T): T[k](); print(k)

