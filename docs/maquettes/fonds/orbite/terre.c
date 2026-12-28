// Terre vue de l'espace : rayon par pixel, vraies cartes (NASA), diffusion simple dans l'atmosphère. Unités : km.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V; static V v(float a,float b,float c){V r={a,b,c};return r;} static V ad(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static V mu(V a,float s){return v(a.x*s,a.y*s,a.z*s);} static float dt(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static V no(V a){return mu(a,1/sqrtf(dt(a,a)));} static V cr(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
#define TW 4096
#define TH 2048
static unsigned char *day,*night,*cloud,*water; static const float R=6371,A=6471,HR=8.0f,HM=1.2f; static const V BR={5.8e-3f,13.5e-3f,33.1e-3f}; static const float BM=2.5e-3f;
static unsigned char*lire(const char*n,size_t s){unsigned char*p=malloc(s);FILE*f=fopen(n,"rb");if(!f||fread(p,1,s,f)!=s){fprintf(stderr,"%s\n",n);exit(1);}fclose(f);return p;}
static float cub(float a,float b,float c,float d,float t){return b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));}
static float ech(const unsigned char*T,int ch,int k,float u,float w){float x=u*TW-.5f,y=w*TH-.5f;int i=floorf(x),j=floorf(y);float fx=x-i,fy=y-j,r[4];for(int b=0;b<4;b++){int yy=j-1+b;yy=yy<0?0:yy>=TH?TH-1:yy;float q[4];for(int a=0;a<4;a++){int xx=((i-1+a)%TW+TW)%TW;q[a]=T[(yy*TW+xx)*ch+k];}r[b]=cub(q[0],q[1],q[2],q[3],fx);}float z=cub(r[0],r[1],r[2],r[3],fy)/255;return z<0?0:z>1?1:z;}
static int sph(V o,V d,float r,float*t0,float*t1){float b=dt(o,d),c=dt(o,o)-r*r,D=b*b-c;if(D<0)return 0;D=sqrtf(D);*t0=-b-D;*t1=-b+D;return *t1>0;}
static void soleil(V p,V s,float*dr,float*dm){float a,b;*dr=*dm=0;if(sph(p,s,R-1,&a,&b)&&a>0){*dr=1e9;return;}if(!sph(p,s,A,&a,&b))return;int N=10;float h=b/N;for(int i=0;i<N;i++){V q=ad(p,mu(s,(i+.5f)*h));float al=sqrtf(dt(q,q))-R;if(al<0)al=0;*dr+=expf(-al/HR)*h;*dm+=expf(-al/HM)*h;}}
int main(int c,char**a){ // sortie W H ss lat lon alt az fov limbeY soleilLat soleilLon nuages
  const char*out=a[1];int W=atoi(a[2]),H=atoi(a[3]),S=atoi(a[4]);float D=M_PI/180,la=atof(a[5])*D,lo=atof(a[6])*D,al=atof(a[7]),az=atof(a[8])*D,fov=atof(a[9])*D,ly=atof(a[10]),sla=atof(a[11])*D,slo=atof(a[12])*D,nu=atof(a[13]);
  day=lire("day.raw",TW*TH*3);night=lire("night.raw",TW*TH);cloud=lire("cloud.raw",TW*TH);water=lire("water.raw",TW*TH);
  V up=v(cosf(la)*cosf(lo),cosf(la)*sinf(lo),sinf(la)),est=v(-sinf(lo),cosf(lo),0),nord=cr(up,est),O=mu(up,R+al),sun=v(cosf(sla)*cosf(slo),cosf(sla)*sinf(slo),sinf(sla));
  float f=(W/2.f)/tanf(fov/2),nl=asinf(R/(R+al)),th=nl-atanf((H/2.f-ly*H)/f);V dir=ad(mu(nord,cosf(az)),mu(est,sinf(az))),fw=ad(mu(up,-cosf(th)),mu(dir,sinf(th))),ri=no(cr(fw,up)),ha=cr(ri,fw);
  float*I=calloc(W*H*9,4); // 0-2 atmosphère, 3-5 sol, 6 lumières, 7 altitude du rayon au plus bas, 8 nuages
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){float*o=I+(y*W+x)*9;for(int k=0;k<S*S;k++){
    float px=x+(k%S+.5f)/S-W/2.f,py=H/2.f-(y+(k/S+.5f)/S);V d=no(ad(ad(mu(fw,f),mu(ri,px)),mu(ha,py)));float t0,t1,g0,g1;float tp=-dt(O,d);V bas=ad(O,mu(d,tp));o[7]+=sqrtf(dt(bas,bas))-R;
    int sol=sph(O,d,R,&g0,&g1)&&g0>0;V tr=v(1,1,1);float at[3]={0,0,0};
    if(sph(O,d,A,&t0,&t1)){if(t0<0)t0=0;if(sol)t1=g0;int N=sol?18:30;float h=(t1-t0)/N,dr=0,dm=0,mu_=dt(d,sun),pr=.0597f*(1+mu_*mu_),g=.76f,pm=.0796f*(1-g*g)/powf(1+g*g-2*g*mu_,1.5f);
      for(int i=0;i<N;i++){V p=ad(O,mu(d,t0+(i+.5f)*h));float q=sqrtf(dt(p,p))-R;if(q<0)q=0;float er=expf(-q/HR)*h,em=expf(-q/HM)*h;dr+=er;dm+=em;float sr,sm;soleil(p,sun,&sr,&sm);if(sr>1e8)continue;float oz=expf(-fabsf(q-25)/9)*0;
        float Tr[3]={expf(-BR.x*(dr+sr)-1.1f*BM*(dm+sm)-.00070f*sr-oz),expf(-BR.y*(dr+sr)-1.1f*BM*(dm+sm)-.0019f*sr-oz),expf(-BR.z*(dr+sr)-1.1f*BM*(dm+sm)-.0001f*sr)};
        at[0]+=Tr[0]*(er*BR.x*pr+em*BM*pm);at[1]+=Tr[1]*(er*BR.y*pr+em*BM*pm);at[2]+=Tr[2]*(er*BR.z*pr+em*BM*pm);}
      tr=v(expf(-BR.x*dr-1.1f*BM*dm),expf(-BR.y*dr-1.1f*BM*dm),expf(-BR.z*dr-1.1f*BM*dm));}
    o[0]+=at[0];o[1]+=at[1];o[2]+=at[2];
    if(sol){V p=ad(O,mu(d,g0)),n=mu(p,1/R);float lat=asinf(n.z),lon=atan2f(n.y,n.x),u=lon/(2*M_PI)+.5f,w=.5f-lat/M_PI;float cl=ech(cloud,1,0,u,w)*nu,wa=ech(water,1,0,u,w),L=ech(night,1,0,u,w);
      float dr=0,dm=0;soleil(mu(n,R+1),sun,&dr,&dm);float cs=dt(n,sun);cs=cs<0?0:cs;float E[3]={cs*expf(-BR.x*dr),cs*expf(-BR.y*dr),cs*expf(-BR.z*dr)};V hv=no(ad(sun,mu(d,-1)));float sp=powf(fmaxf(0,dt(n,hv)),90)*wa*(1-cl)*.35f;
      float T[3]={tr.x,tr.y,tr.z};for(int k2=0;k2<3;k2++){float c0=ech(day,3,k2,u,w);c0=powf(c0,2.2f);float s=c0*(1-cl)+cl*.82f;o[3+k2]+=T[k2]*(s*(E[k2]+0)+sp*E[k2]);}
      float lum=0.f;(void)lum;o[6]+=L*(1-.75f*cl)*T[0];o[8]+=((powf(ech(day,3,0,u,w),2.2f)*.45f+powf(ech(day,3,1,u,w),2.2f)*.55f)*(1-wa*.80f)*(1-cl)+wa*.012f+cl*.75f)*T[1];}
  }for(int k=0;k<9;k++)o[k]/=S*S;}
  FILE*g=fopen(out,"wb");fwrite(I,4,W*H*9,g);fclose(g);V L0=no(O);fprintf(stderr,"th %.1f\n",th/D);(void)L0;return 0;}
