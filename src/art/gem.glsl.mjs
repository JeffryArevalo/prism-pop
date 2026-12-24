// The gems: smooth glass dome on top, cut facets underneath, traced with refraction, absorption and dispersion.
export const gemSrc = ({ kind, sp = 0 }) => `#version 300 es
precision highp float;
#define K ${kind}
#define SPX ${sp}
uniform vec2 uRes, uOff, uJit; uniform float uSeed, uZoom; uniform vec3 uCol, uDeep, uHot; out vec4 o;
const float PI = 3.14159265;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float d2(vec2 p){ return dot(p,p); }
float heart(vec2 p){ p.x=abs(p.x); if(p.y+p.x>1.) return length(p-vec2(.25,.75))-sqrt(2.)/4.;
  return sqrt(min(d2(p-vec2(0,1)), d2(p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); }
float star(vec2 p, float r, float rf){ const vec2 k1=vec2(.809016994,-.587785252), k2=vec2(-k1.x,k1.y);
  p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r;
  vec2 ba=rf*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
float hexa(vec2 p, float r){ const vec3 k=vec3(-.866025404,.5,.577350269); p=abs(p); p-=2.*min(dot(k.xy,p),0.)*k.xy; p-=vec2(clamp(p.x,-k.z*r,k.z*r),r); return length(p)*sign(p.y); }
float box2(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float tri(vec2 p, float r){ const float k=sqrt(3.); p.x=abs(p.x)-r; p.y=p.y+r/k; if(p.x+k*p.y>0.) p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.; p.x-=clamp(p.x,-2.*r,0.); return -length(p)*sign(p.y); }
float drop(vec2 p, float r1, float r2, float h){ p.x=abs(p.x); float b=(r1-r2)/h, a=sqrt(1.-b*b), k=dot(p,vec2(-b,a));
  if(k<0.) return length(p)-r1; if(k>a*h) return length(p-vec2(0,h))-r2; return dot(p,vec2(a,b))-r1; }

// silhouettes: a sharp core, swept with a ball of radius RR so every corner comes out soft
#if K==0
  #define RR .24
  float shape(vec2 p){ return heart((p+vec2(0,.77))/1.33)*1.33; }
#elif K==1
  #define RR .20
  float shape(vec2 p){ return hexa(p*rot(PI/6.), .70); }
#elif K==2
  #define RR .17
  float shape(vec2 p){ return star(p+vec2(0,.05), .88, .62); }
#elif K==3
  #define RR .26
  float shape(vec2 p){ return box2(p, vec2(.60)); }
#elif K==4
  #define RR .24
  float shape(vec2 p){ return drop(p+vec2(0,.26), .56, .02, .98); }
#else
  #define RR .19
  float shape(vec2 p){ vec2 q=p*rot(PI/4.); q=vec2(q.x,q.y); p=vec2(p.x*1.06,p.y*.94); q=p*rot(PI/4.); return box2(q, vec2(.585))*.96; }
#endif

float dome(vec3 p, float s){                // rounded pillow
  float hz=.12+.20*smoothstep(0.,-.55,s);
  vec2 w=vec2(s, abs(p.z)-hz); return length(max(w,0.))+min(max(w.x,w.y),0.)-RR;
}
float map(vec3 p){
  float s=shape(p.xy), d=dome(p,s);
  if(p.z<.3){                               // the back is cut into facets that follow the outline
    float t=max(-s,-RR*.7), a=(-p.z-.20-.95*t)/sqrt(1.+.95*.95), b=(-p.z-.34-.34*t)/sqrt(1.+.34*.34);
    d=max(d,max(a,b));
  }
  return d;
}
vec3 nrm(vec3 p){ vec2 e=vec2(.0012,0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx))); }

float softbox(vec3 d, vec3 c, vec3 u, vec3 v, vec2 s, float e){ // rectangular studio light
  float k=dot(d,c); if(k<=0.) return 0.; vec3 h=d/k-c; vec2 q=abs(vec2(dot(h,u),dot(h,v)))-s; return smoothstep(e,-e,max(q.x,q.y)); }
vec3 env(vec3 d){
  float up=d.y*.5+.5;
  vec3 c=mix(vec3(.10,.09,.16), vec3(.62,.66,.86), smoothstep(.1,1.,up));
  vec3 L=normalize(vec3(-.52,.72,.62)), u=normalize(cross(vec3(0,1,0),L)), v=cross(L,u);
  c+=vec3(1.,.98,.95)*9.*softbox(d,L,u,v,vec2(.40,.26),.05);
  vec3 L2=normalize(vec3(.80,-.25,.62)); u=normalize(cross(vec3(0,1,0),L2)); v=cross(L2,u);
  c+=vec3(.85,.92,1.)*1.7*softbox(d,L2,u,v,vec2(.10,.55),.08);
  return c;
}
vec3 back(vec3 d){                          // what the light looks like through the stone
  float g=smoothstep(-.9,.75,-d.y*.9+d.x*.35);
  vec3 c=mix(vec3(.35),vec3(2.15),g);
  c+=2.4*smoothstep(.80,.97,dot(d,normalize(vec3(.35,-.72,-.6))));
  return c;
}
float inside(vec3 ro, vec3 rd){ float t=.01; for(int i=0;i<70;i++){ float h=-map(ro+rd*t); if(h<.0008) break; t+=max(h*.85,.002); if(t>4.) break; } return t; }

float through(vec3 p, vec3 rd, vec3 n, float ior, float ab, int ch){
  vec3 d=refract(rd,n,1./ior); float path=0., k=1.;
  for(int b=0;b<4;b++){
    float t=inside(p-n*.004,d); p+=d*t; path+=t; vec3 m=-nrm(p); vec3 r=refract(d,m,ior);
    if(dot(r,r)>.5){ vec3 e = r.z<0. ? back(r) : env(r)*.6; return k*e[ch]*exp(-ab*path); }
    d=reflect(d,m); n=m*-1.; n=-m; p+=m*.004; k*=.96; n=-m;
  }
  return k*back(d)[ch]*exp(-ab*path);
}

vec4 sample1(vec2 uv){
  vec3 ro=vec3(uv,3.), rd=vec3(0,0,-1); float t=0.; bool hit=false;
  for(int i=0;i<110;i++){ float h=map(ro+rd*t); if(h<.0007){hit=true;break;} t+=h*.85; if(t>5.) break; }
  if(!hit) return vec4(0);
  vec3 p=ro+rd*t, n=nrm(p), v=-rd; float nv=max(dot(n,v),0.);
  vec3 ab=-log(max(uCol,vec3(.003)))*1.25;
  vec3 tr=vec3(through(p,rd,n,1.50,ab.x,0),through(p,rd,n,1.53,ab.y,1),through(p,rd,n,1.56,ab.z,2));
  tr*=1.45; tr=tr/(1.+max(max(tr.r,tr.g),tr.b)*.22);
  float e=-(shape(p.xy)-RR);                // distance in from the outline
  // body colour keeps every stone readable at thumb size
  float lit=.5+.5*dot(n,normalize(vec3(-.38,.80,.46)));
  vec3 body=mix(uDeep,uCol*1.12,smoothstep(.12,.90,lit));
  body=mix(body,uHot,.60*smoothstep(.15,-.85,p.y-p.x*.25)*smoothstep(.10,.42,e));
  vec3 c=mix(body,tr,.56);
  c=mix(uDeep*.62,c,smoothstep(-.01,.15,e)*.86+.14);         // darker rim gives a crisp outline
  float F=.035+.80*pow(1.-nv,5.);
  c=c*(1.-F)+env(reflect(rd,n))*F*.8;
  // light catching the shoulder: a hard window highlight, its soft halo, and a bounce below
  float k=dot(n,normalize(vec3(-.44,.66,.61)));
  c+=vec3(1.,.99,.97)*(.95*smoothstep(.952,.972,k)+.20*smoothstep(.80,.97,k));
  c+=vec3(1.)*.55*smoothstep(.988,.995,dot(n,normalize(vec3(.50,.56,.66))));
  c+=uHot*.70*pow(max(dot(n,normalize(vec3(.42,-.74,.42))),0.),9.);
#if SPX==3
  // Boom Gem: gold setting around the stone, white-hot star burning inside
  float a=atan(p.y,p.x), r=length(p.xy), ray=pow(abs(cos(a*4.)),6.);
  vec3 fire=mix(uHot,vec3(1.),.6);
  c+=fire*(1.55*exp(-r*r*30.)+1.15*ray*exp(-r*6.2)+.10*exp(-r*2.6));
  vec3 rf=reflect(rd,normalize(n+vec3(.03*sin(a*24.),.03*cos(a*24.),0.)));
  float g=.5+.5*rf.y, band=smoothstep(.45,.62,g)*(1.-smoothstep(.72,.95,g)*.35);
  vec3 gold=mix(vec3(.30,.075,.002),vec3(1.,.50,.045),band); gold=mix(gold,vec3(1.3,1.0,.42),smoothstep(.62,.95,g)*.75);
  gold+=vec3(1.,.95,.8)*1.1*smoothstep(.93,.97,k); gold*=.55+.45*smoothstep(0.,.07,e);
  c=mix(gold,c*(.55+.45*smoothstep(.20,.30,e)),smoothstep(.205,.225,e));
#endif
  return vec4(c,1);
}
void main(){
  vec2 px=gl_FragCoord.xy+uOff+uJit; vec2 uv=(px-.5*uRes)/uRes.y*uZoom;
  o=sample1(uv);
}`;
export const GEMS = [
  { name: 'ruby',     col: [1.00, 0.012, 0.045], deep: [0.30, 0.000, 0.030], hot: [1.00, 0.20, 0.16] },
  { name: 'amber',    col: [1.00, 0.215, 0.003], deep: [0.46, 0.045, 0.000], hot: [1.00, 0.56, 0.08] },
  { name: 'citrine',  col: [1.00, 0.660, 0.006], deep: [0.58, 0.190, 0.000], hot: [1.00, 0.95, 0.28] },
  { name: 'emerald',  col: [0.02, 0.740, 0.070], deep: [0.00, 0.190, 0.050], hot: [0.55, 1.00, 0.20] },
  { name: 'sapphire', col: [0.01, 0.260, 1.000], deep: [0.00, 0.030, 0.330], hot: [0.14, 0.82, 1.00] },
  { name: 'amethyst', col: [0.46, 0.030, 0.950], deep: [0.10, 0.000, 0.310], hot: [0.98, 0.40, 1.00] },
];

// The logo: glass letters from a distance field, with a white rim, a dark sticker edge and a soft shadow.
export const logoSrc = gemSrc({ kind: 3 })
  .replace('uniform float uSeed, uZoom;', 'uniform float uSeed, uZoom; uniform sampler2D uTex;')
  .replace(/#if K==0[\s\S]*?#endif/, `
  #define RR .030
  vec2 tx(vec2 p){ vec2 s=vec2(textureSize(uTex,0)); vec2 q=(p*s.y*.5+s*.5)-.5, i=floor(q), f=q-i;
    #define T(a,b) texelFetch(uTex,ivec2(clamp(i+vec2(a,b),vec2(0),s-1.)),0)
    return vec2(mix(mix(T(0,0).x,T(1,0).x,f.x),mix(T(0,1).x,T(1,1).x,f.x),f.y),T(0,0).y); }
  float shape(vec2 p){ return tx(p).x+.010; }`)
  .replace('float hz=.12+.20*smoothstep(0.,-.55,s);', 'float hz=.030+.085*smoothstep(0.,-.12,s);')
  .replace('float t=max(-s,-RR*.7), a=(-p.z-.20-.95*t)/sqrt(1.+.95*.95), b=(-p.z-.34-.34*t)/sqrt(1.+.34*.34);', 'float t=max(-s,-RR*.7), a=(-p.z-.055-.95*t)/sqrt(1.+.95*.95), b=(-p.z-.09-.34*t)/sqrt(1.+.34*.34);')
  .replace('if(p.z<.3){', 'if(p.z<.02){').replace('vec2 e=vec2(.0012,0)', 'vec2 e=vec2(.0045,0)').replace('*1.25;', '*3.4;')
  .replace('smoothstep(.15,-.85,p.y-p.x*.25)*smoothstep(.10,.42,e)', 'smoothstep(.02,.10,e)*(.5-.5*n.y)').replace('smoothstep(-.01,.15,e)*.86+.14', 'smoothstep(-.004,.030,e)*.80+.20')
  .replace(/void main\(\)\{[\s\S]*$/, `
vec3 COL[8]; vec3 DEEP[8]; vec3 HOT[8];
void main(){
  COL=vec3[8](vec3(1.,.012,.045),vec3(1.,.215,.003),vec3(1.,.66,.006),vec3(.02,.74,.07),vec3(.01,.30,1.),vec3(.46,.03,.95),vec3(1.,.05,.42),vec3(1.));
  DEEP=vec3[8](vec3(.30,0.,.03),vec3(.46,.045,0.),vec3(.58,.19,0.),vec3(0.,.19,.05),vec3(0.,.03,.33),vec3(.10,0.,.31),vec3(.34,0.,.13),vec3(.1));
  HOT=vec3[8](vec3(1.,.20,.16),vec3(1.,.56,.08),vec3(1.,.95,.28),vec3(.55,1.,.20),vec3(.14,.82,1.),vec3(.98,.40,1.),vec3(1.,.42,.80),vec3(1.));
  vec2 uv=(gl_FragCoord.xy+uOff+uJit-.5*uRes)/uRes.y*2.; vec2 f=tx(uv);
  int id=int(f.y+.5); gCol=COL[id]; gDeep=DEEP[id]; gHot=HOT[id];
  vec4 c=vec4(0);
  float sh=tx(uv+vec2(-.012,.050)).x; c=vec4(vec3(.015,.0,.05),1.)*.55*smoothstep(.135,.02,sh);
  float dk=smoothstep(.004,-.004,f.x-.088); vec3 edge=mix(vec3(.060,.010,.20),vec3(.17,.045,.50),smoothstep(-.8,.8,uv.y)); c=mix(c,vec4(edge,1.),dk);
  float wh=smoothstep(.004,-.004,f.x-.048); vec3 w=mix(vec3(.60,.58,.92),vec3(1.),smoothstep(-.6,.5,uv.y+f.x*4.)); c=mix(c,vec4(w,1.),wh);
  if(f.x<.03&&id<7){ vec4 g=sample1(uv); c=mix(c,g,g.a); }
  o=c;
}`)
  .replace('uniform vec3 uCol, uDeep, uHot;', 'vec3 gCol, gDeep, gHot;').replaceAll('uCol', 'gCol').replaceAll('uDeep', 'gDeep').replaceAll('uHot', 'gHot');
export const LOGO = { w: 2200, h: 1600, letters: [
  { ch: 'P', x: -.93, y: .37, size: .78, rot: .17, id: 0 }, { ch: 'r', x: -.46, y: .44, size: .78, rot: .09, id: 1 }, { ch: 'i', x: -.115, y: .56, size: .78, rot: .03, id: 2 },
  { ch: 's', x: .205, y: .485, size: .78, rot: -.05, id: 3 }, { ch: 'm', x: .80, y: .385, size: .78, rot: -.14, id: 4 },
  { ch: 'P', x: -.72, y: -.40, size: 1.05, rot: .08, id: 6 }, { ch: 'p', x: .74, y: -.50, size: 1.05, rot: -.08, id: 5 }, { circle: .272, x: .02, y: -.455, id: 7 } ] };
