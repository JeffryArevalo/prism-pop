// The five worlds of the map: small 3D dioramas seen from above at an angle, ready to scroll.
// pathX is repeated in js/map.js, so level buttons sit exactly on the painted path.
export const ASPECT = 2.4;
export const worldSrc = w => `#version 300 es
precision highp float;
#define W ${w}
uniform vec2 uRes, uOff, uJit; uniform float uSeed; out vec4 o;
const float PI=3.14159265, HH=${ASPECT.toFixed(1)}, SP=.766, CP=.643;   // half height; camera pitch
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec4 h42(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
float noise(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); float a=h22(i).x,b=h22(i+vec2(1,0)).x,c=h22(i+vec2(0,1)).x,d=h22(i+vec2(1,1)).x; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 p){ return .5*noise(p)+.25*noise(p*2.03+7.)+.125*noise(p*4.1+3.)+.0625*noise(p*8.2+1.); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float caps(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r; }
float ell(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float cone(vec3 p, float h, float r){ vec2 q=vec2(length(p.xz),p.y); return max(dot(q-vec2(r,0),normalize(vec2(h,r))),-q.y)-.008; }

float pathX(float v){ float s = W==1||W==3 ? -1. : 1.; return .56*s*sin(2.*PI*1.5*v)+.06*sin(2.*PI*3.*v); }
float vOf(float z){ return (-z*SP+HH)/(2.*HH); }
float pathD(vec2 q){ float e=.012, v=vOf(q.y), x=pathX(v), dx=(pathX(v+e)-pathX(v-e))/(2.*e)*(-SP/(2.*HH)); return abs(q.x-x)/sqrt(1.+dx*dx); }

#if W==0
  #define CELL .30
  const vec3 SUN=vec3(1.28,1.14,.86), SKY=vec3(.38,.50,.66), LDIR=vec3(-.55,.72,.36);
  float ground(vec2 q){ return .16*(fbm(q*1.5+2.)-.45)*smoothstep(.08,.5,pathD(q)); }
#elif W==1
  #define CELL .32
  const vec3 SUN=vec3(1.30,1.16,.92), SKY=vec3(.40,.54,.70), LDIR=vec3(-.55,.72,.36);
  float ground(vec2 q){ float d=pathD(q); float a=.055-.42*max(d-.24-.16*fbm(q*2.3+4.),0.); vec2 c=floor(q/1.1); vec2 r=h22(c+9.); float isl=.10-1.7*max(length((q-(c+.42+.16*r)*1.1))-.09-.09*r.x,0.); return max(max(a,isl)+.02*fbm(q*6.),-.30); }
#elif W==2
  #define CELL .34
  const vec3 SUN=vec3(1.36,1.06,.74), SKY=vec3(.42,.42,.60), LDIR=vec3(-.60,.62,.42);
  float ground(vec2 q){ float d=pathD(q); float m=smoothstep(.22,.95,d+.55*fbm(q*1.9+5.)-.18)*.62*smoothstep(.30,.75,HH-abs(q.y*SP)); float k=m/.13, f=floor(k), t=smoothstep(.55,.95,k-f); return (f+t)*.13+.012*fbm(q*7.); }
#elif W==3
  #define CELL .30
  const vec3 SUN=vec3(.46,.42,.78), SKY=vec3(.20,.17,.42), LDIR=vec3(-.50,.74,.40);
  float ground(vec2 q){ float d=pathD(q); return .30*(fbm(q*2.1+1.)-.42)*smoothstep(.10,.6,d)+.10*smoothstep(.5,.62,fbm(q*3.+9.))*smoothstep(.16,.4,d); }
#else
  #define CELL .31
  const vec3 SUN=vec3(.86,.50,.66), SKY=vec3(.13,.21,.62), LDIR=vec3(-.70,.46,.42);
  float ground(vec2 q){ return (.26*(fbm(q*1.5+6.)-.42)+.05*fbm(q*4.))*smoothstep(.08,.5,pathD(q)); }
#endif

// one ornament per grid cell: returns distance and material
vec2 un(vec2 a, vec2 b){ if(a.x<b.x) return a; return b; }
vec2 prop(vec3 p, vec4 r, float edge, float pd){
  float s=mix(.72,1.18,r.z)*mix(.85,1.25,edge); vec3 q=p/s; q.xz*=rot(r.w*6.28); vec2 d=vec2(9.,0.);
#if W==0
  if(r.x<.52||edge>.75){                                                                   // round trees
    d=vec2(caps(q,vec3(0,-.05,0),vec3(0,.12,0),.022),10.); float f=length(q-vec3(0,.235,0))-.105; f=smin(f,length(q-vec3(.075,.18,.03))-.075,.05); f=smin(f,length(q-vec3(-.07,.19,.045))-.07,.05); f=smin(f,length(q-vec3(.0,.17,-.075))-.07,.05); d=un(d,vec2(f,11.+floor(r.w*3.))); }
  else if(r.x<.70){ float f=length(q-vec3(0,.02,0))-.075; f=smin(f,length(q-vec3(.07,.01,.02))-.055,.04); f=smin(f,length(q-vec3(-.065,.01,.0))-.05,.04); d=vec2(f,14.); }
  else { for(int i=0;i<4;i++){ float a=float(i)*1.7; vec3 c=vec3(cos(a)*.06,.062+.012*sin(a*3.),sin(a)*.06); d=un(d,vec2(length(q-c)-.026,20.+floor(r.w*3.99))); d=un(d,vec2(caps(q,c*vec3(.8,0,.8),c,.006),14.)); } }
#elif W==1
  if(r.x<.46){ vec3 t=vec3(.05,.30,0.); vec3 b=q; b.x-=.05*smoothstep(0.,.3,q.y)*(q.y/.3); d=vec2(caps(b,vec3(0,-.05,0),vec3(0,.29,0),.020-.006*clamp(q.y/.3,0.,1.)),10.);
    for(int i=0;i<7;i++){ float a=float(i)*.8976; vec3 l=q-t; l.xz*=rot(a); float u=clamp(l.x/.20,0.,1.); l.y+=.16*u*u-.05*u; float lf=ell(l-vec3(.10,.0,0.),vec3(.115,.012,.036)); d=un(d,vec2(lf*.7,15.)); }
    d=un(d,vec2(length(q-t-vec3(.02,-.03,.025))-.022,16.)); d=un(d,vec2(length(q-t-vec3(-.02,-.035,.02))-.022,16.)); }
  else if(r.x<.64){ float f=9.; for(int i=0;i<5;i++){ float a=float(i)*1.2566; f=smin(f,caps(q,vec3(0,.01,0),vec3(cos(a)*.075,.012,sin(a)*.075),.022),.02); } d=vec2(f,17.); }
  else if(r.x<.82){ d=vec2(ell(q-vec3(0,.0,0),vec3(.09,.06,.075)),18.); d=un(d,vec2(ell(q-vec3(.09,.0,.05),vec3(.05,.035,.045)),18.)); }
  else { float f=9.; for(int i=0;i<6;i++){ float a=float(i)*1.05; f=smin(f,caps(q,vec3(cos(a)*.02,-.02,sin(a)*.02),vec3(cos(a)*.085,.12+.03*sin(a*2.),sin(a)*.085),.017),.025); } d=vec2(f,19.); }
#elif W==2
  if(r.x<.42){ float f=caps(q,vec3(0,-.05,0),vec3(0,.27,0),.040); f=smin(f,caps(q,vec3(0,.10,0),vec3(.09,.12,0),.026),.03); f=smin(f,caps(q,vec3(.09,.12,0),vec3(.095,.20,0),.026),.03); f=smin(f,caps(q,vec3(0,.15,0),vec3(-.08,.16,0),.023),.03); f=smin(f,caps(q,vec3(-.08,.16,0),vec3(-.085,.225,0),.023),.03); d=vec2(f+.004*sin(atan(q.z,q.x)*10.),15.); d=un(d,vec2(length(q-vec3(0,.315,0))-.024,20.)); }
  else if(r.x<.70){ d=vec2(ell(q,vec3(.10,.08,.08))+.012*noise(q.xz*30.),18.); d=un(d,vec2(ell(q-vec3(.10,-.01,.04),vec3(.055,.045,.05)),18.)); }
  else { float f=9.; for(int i=0;i<8;i++){ float a=float(i)*.785; f=min(f,caps(q,vec3(0),vec3(cos(a)*.07,.08+.03*sin(a*5.),sin(a)*.07),.007)); } d=vec2(f,14.); }
#elif W==3
  if(r.x<.62){ for(int i=0;i<5;i++){ float a=float(i)*2.4+r.w*3., H=(i==0?.34:.21-.022*float(i)); vec3 c=q-vec3(cos(a),0,sin(a))*(i==0?0.:.055); c.xy*=rot((i==0?.06:.42)*cos(a)); c.zy*=rot((i==0?.05:.42)*sin(a));
      float w=.036-.003*float(i); float hx=max(abs(c.x)*.866+abs(c.z)*.5,abs(c.z))-w; float f=max(max(hx,-c.y-.05),(c.y-H+(abs(c.x)+abs(c.z))*1.5)*.55); d=un(d,vec2(f,22.+floor(r.y*2.99))); } }
  else { d=vec2(caps(q,vec3(0,-.03,0),vec3(.0,.11,0),.024),25.); vec3 c=q-vec3(0,.13,0); float cap=max(length(c*vec3(1.,1.25,1.))-.095,-c.y-.004); d=un(d,vec2(cap*.8,26.+floor(r.w*1.99))); vec3 e=q-vec3(.10,.0,.05); d=un(d,vec2(caps(e,vec3(0,-.03,0),vec3(0,.05,0),.014),25.)); d=un(d,vec2(max(length((e-vec3(0,.06,0))*vec3(1.,1.25,1.))-.052,-(e.y-.056))*.8,26.+floor(r.w*1.99))); }
#else
  if(r.x<.66||edge>.75){ d=vec2(caps(q,vec3(0,-.05,0),vec3(0,.08,0),.022),10.); for(int i=0;i<3;i++){ float k=float(i); d=un(d,vec2(cone(q-vec3(0,.055+.095*k,0),.17-.02*k,.125-.032*k)*.8,28.)); } }
  else if(r.x<.84){ d=vec2(ell(q,vec3(.10,.07,.08)),18.); }
  else { for(int i=0;i<4;i++){ float a=float(i)*2.4, H=(i==0?.25:.14); vec3 c=q-vec3(cos(a),0,sin(a))*(i==0?0.:.05); c.xy*=rot((i==0?.05:.4)*cos(a)); float hx=max(abs(c.x)*.866+abs(c.z)*.5,abs(c.z))-.032; d=un(d,vec2(max(max(hx,-c.y-.05),(c.y-H+(abs(c.x)+abs(c.z))*1.5)*.55),29.)); } }
#endif
  return vec2(d.x*s,d.y); }

float cloud(vec3 p){                          // cloud banks hide the seam between two worlds
  float sy=p.y*CP-p.z*SP, e=HH-abs(sy); if(e>.80) return e-.66; float d=9., up=sy>0.?-1.:1.;
  vec3 q=p; q.z=up*p.z; float base=HH/SP;
  for(int k=min(int(uSeed),0);k<12;k++){ float row=float(k/3), w=.30-.03*row; float c=floor(p.x/w+.5*mod(row,2.))+float(k%3-1); vec2 r=h22(vec2(c+50.,row*7.+(up>0.?3.:0.)+float(W)*5.));
    vec3 o2=vec3((c+.5-.5*mod(row,2.))*w+(r.x-.5)*.12,.20-.045*row+.06*r.y,base+.10-.125*row-.10*r.y); d=smin(d,length(q-o2)-(.205-.030*row+.05*r.x),.035); }
  return d; }

vec3 lampAt(float k){ float v=(k+.5)/10.; return vec3(pathX(v)+(mod(k,2.)<.5?.235:-.235),0.,-(v*2.*HH-HH)/SP); }
vec2 lamp(vec3 p){                             // little lamp posts light the darker worlds
  float k=floor(vOf(p.z)*10.); if(k<1.||k>8.) return vec2(9.,0.); vec3 q=p-lampAt(k); q.y-=ground(lampAt(k).xz); float d=caps(q,vec3(0,-.02,0),vec3(0,.20,0),.014); d=min(d,ell(q-vec3(0,.300,0),vec3(.056,.016,.056)));
  float b=length(q-vec3(0,.246,0))-.047; return b<d?vec2(b,31.):vec2(d,30.); }

vec2 map(vec3 p){
  float g=ground(p.xz); vec2 d=vec2((p.y-g)*.62,1.);
#if W==1
  if(p.y<d.x) d=vec2(p.y,2.);
#endif
  if(p.y>=g+.60) d.x=min(d.x,p.y-g-.52);
  else { vec2 c0=floor(p.xz/CELL); float lim=9.;
    for(int k=min(int(uSeed),0);k<9;k++){ vec2 c=c0+vec2(k%3-1,k/3-1); vec4 r=h42(c+float(W)*17.); vec2 q=(c+.5+(r.xy-.5)*.62)*CELL; if(length(p.xz-q)>CELL*1.25) continue; float pd=pathD(q); float edge=smoothstep(.45,.95,abs(q.x));
      if(pd<.185||HH-abs(q.y*SP)<.40) continue; float den = W==0?.80:W==1?.72:W==2?.52:W==3?.62:.70; if(h11(r.y*91.7+r.z*13.)>den) continue; float y0=ground(q);
#if W==1
      if(y0<.012) continue;
#endif
#if W==2
      if(abs(ground(q+.05)-y0)>.03) continue;
#endif
      d=un(d,prop(p-vec3(q.x,y0,q.y),vec4(h22(c*3.+1.),r.zw),edge,pd)); } 
    d.x=min(d.x,CELL*.55); }
#if W>=3
  d=un(d,lamp(p));
#endif
  float cl=cloud(p); if(cl<d.x) d=vec2(cl,3.); return d; }
vec3 nrm(vec3 p){ vec3 n=vec3(0); int z=min(int(uSeed),0); for(int i=z;i<4;i++){ vec3 e=.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.); n+=e*map(p+e*.0026).x; } return normalize(n); }
float shadow(vec3 p, vec3 l){ float j=h22(gl_FragCoord.xy+uOff+uSeed*17.3).x, r=1.,t=.012+.012*j; for(int i=min(int(uSeed),0);i<64;i++){ float h=map(p+l*t).x; r=min(r,11.*h/t); t+=clamp(h,.012,.10)*mix(.55,1.,j); if(r<.01||t>1.5) break; } return clamp(r,0.,1.); }   // j: uneven steps, so no lines show
float ao(vec3 p, vec3 n){ float a=0.,k=1.; for(int i=1+min(int(uSeed),0);i<6;i++){ float h=.028*float(i); a+=(h-map(p+n*h).x)*k; k*=.72; } return clamp(1.-3.4*a,0.,1.); }

vec3 albedo(vec3 p, vec3 n, float m, out vec3 e, out float gl){ e=vec3(0); gl=0.; vec2 q=p.xz; float pd=pathD(q), f=fbm(q*5.), f2=noise(q*26.);
  float pth=smoothstep(.118,.104,pd+.018*(f2-.5)), rim=smoothstep(.140,.126,pd+.018*(f2-.5));
  float spk; { vec2 g=q*44., gi=floor(g); vec2 r=h22(gi); spk=step(.955,r.x)*smoothstep(.30,.18,length(fract(g)-.3-.4*h22(gi+3.))); }
  float dash=smoothstep(.55,.42,abs(fract(vOf(p.z)*40.)-.5)*2.);
  if(m==3.) return vec3(.80,.79,.90);
  if(m==30.) return vec3(.16,.10,.16); if(m==31.){ e=vec3(1.5,.92,.36); return vec3(1.); }
#if W==0
  if(m==1.){ vec3 c=mix(vec3(.18,.50,.055),vec3(.42,.70,.10),f*1.25); c=mix(c,vec3(.60,.78,.16),smoothstep(.62,.8,noise(q*3.+4.))*.5); c=mix(c,noise(q*4.)>.5?vec3(1.,.96,.84):vec3(1.,.80,.30),spk); c=mix(c,vec3(.50,.30,.12),rim); return mix(c,mix(vec3(.88,.66,.36),vec3(.98,.82,.52),f2),pth); }
  if(m==10.) return vec3(.36,.19,.09); if(m==11.) return mix(vec3(.10,.42,.06),vec3(.36,.70,.10),smoothstep(-.2,.9,n.y)); if(m==12.) return mix(vec3(.16,.50,.05),vec3(.58,.78,.10),smoothstep(-.2,.9,n.y)); if(m==13.) return mix(vec3(.80,.18,.32),vec3(1.,.48,.58),smoothstep(-.2,.9,n.y));
  if(m==14.) return vec3(.18,.52,.08); if(m==20.) return vec3(1.,.16,.22); if(m==21.) return vec3(1.,.74,.05); if(m==22.) return vec3(.66,.28,1.); if(m==23.) return vec3(1.,.98,.95);
#elif W==1
  if(m==1.){ vec3 c=mix(vec3(.93,.76,.46),vec3(1.,.90,.66),f*1.3); float g=smoothstep(.55,.68,fbm(q*3.4+3.))*smoothstep(.17,.25,pd)*smoothstep(.02,.05,p.y); c=mix(c,vec3(.34,.66,.16),g); c=mix(c,vec3(.62,.44,.24),rim*.75); return mix(c,mix(vec3(.80,.55,.30),vec3(.93,.70,.42),step(.5,fract(vOf(p.z)*92.))*.6+f2*.4),pth); }
  if(m==2.){ float h=-ground(q); vec3 c=mix(vec3(.16,.86,.80),vec3(.02,.44,.74),smoothstep(.02,.24,h)); float fo=smoothstep(.030,.012,h+.012*noise(q*18.)); fo=max(fo,.65*smoothstep(.006,.0,abs(h-.055-.012*noise(q*12.)))); c+=.10*smoothstep(.70,.86,noise(q*vec2(9.,22.)+noise(q*8.)*2.)); gl=.55; return mix(c,vec3(1.),fo*.92); }
  if(m==10.) return mix(vec3(.50,.30,.16),vec3(.70,.46,.26),step(.5,fract(p.y*28.))); if(m==15.) return mix(vec3(.08,.46,.12),vec3(.40,.78,.16),smoothstep(.0,.9,n.y)); if(m==16.) return vec3(.34,.17,.08); if(m==17.) return vec3(1.,.40,.18); if(m==18.) return vec3(.62,.58,.60); if(m==19.) return vec3(1.,.24,.40);
#elif W==2
  if(m==1.){ float st=fract(p.y/.13); vec3 c=mix(vec3(.80,.32,.10),vec3(.96,.52,.20),smoothstep(.1,.9,st)); c=mix(c,vec3(.62,.20,.10),smoothstep(.12,.0,abs(st-.35))*.6); float top=smoothstep(.75,.95,n.y); c=mix(c,mix(vec3(.96,.62,.30),vec3(1.,.76,.44),f*1.3),top); c=mix(c,vec3(.66,.34,.14),rim*top); return mix(c,mix(vec3(1.,.84,.58),vec3(1.,.92,.72),f2),pth*top); }
  if(m==15.) return mix(vec3(.10,.42,.16),vec3(.34,.66,.24),smoothstep(-.3,.8,n.y)+.2*sin(atan(p.z,p.x)*40.)); if(m==20.) return vec3(1.,.20,.42); if(m==18.) return vec3(.72,.34,.18); if(m==14.) return vec3(.80,.62,.18);
#elif W==3
  if(m==1.){ vec3 c=mix(vec3(.13,.075,.30),vec3(.27,.16,.52),f*1.5); c=mix(c,vec3(.10,.34,.50),smoothstep(.60,.75,noise(q*3.+8.))*.5); e=vec3(.10,.75,1.)*.8*spk; c=mix(c,vec3(.08,.03,.20),rim); e+=vec3(.55,.30,1.)*.10*pth; return mix(c,mix(vec3(.46,.36,.82),vec3(.62,.52,.98),f2),pth); }
  if(m>=22.&&m<25.){ vec3 c=m==22.?vec3(.10,.80,1.):m==23.?vec3(1.,.26,.86):vec3(.52,.34,1.); e=c*(.42+.55*smoothstep(-.05,.35,p.y)); gl=.8; return c; } if(m==25.) return vec3(.78,.72,.92); if(m==26.){ e=vec3(.02,.55,.62)*.5; return vec3(.10,.86,.90); } if(m==27.){ e=vec3(.85,.10,.45)*.42; return vec3(1.,.28,.58); }
#else
  if(m==1.){ vec3 c=mix(vec3(.62,.72,.98),vec3(.92,.94,1.),smoothstep(.2,.7,f+n.y*.2)); c=mix(c,vec3(.20,.28,.62),rim*.8); e=vec3(.7,.85,1.)*.5*spk; return mix(c,mix(vec3(.44,.74,1.),vec3(.66,.88,1.),f2),pth); }
  if(m==10.) return vec3(.32,.20,.22); if(m==28.){ float sn=smoothstep(.66,.76,n.y+.24*noise(p.xz*30.+p.y*14.)); return mix(vec3(.015,.26,.30),vec3(.92,.96,1.),sn); } if(m==18.) return mix(vec3(.44,.46,.66),vec3(.97,.98,1.),smoothstep(.45,.7,n.y)); if(m==29.){ e=vec3(.10,.62,1.)*.75; gl=.8; return vec3(.35,.86,1.); }
#endif
  return vec3(.5); }

void main(){
  vec2 uv=(gl_FragCoord.xy+uOff+uJit)/uRes; float sx=uv.x*2.-1., sy=(uv.y*2.-1.)*HH;
  vec3 rd=vec3(0,-SP,-CP), U=vec3(0,CP,-SP), ro=vec3(sx,0,0)+U*sy; ro+=-rd*((1.1-ro.y)/SP);
  float t=0., m=1., k=.86, was=1.; for(int i=min(int(uSeed),0);i<190;i++){ vec2 h=map(ro+rd*t); m=h.y; if(abs(h.x)<.0004) break; if(h.x*was<0.) k*=.5; was=h.x; t+=h.x*k; if(t>4.) break; }   // overshoots a cliff? back out in ever smaller steps
  vec3 p=ro+rd*t, n=nrm(p), l=normalize(LDIR), e; float gl; vec3 a=albedo(p,n,m,e,gl);
  float nl=dot(n,l), sh=shadow(p+n*.004,l), oc=ao(p,n), soft = m==3.?.55:m>=11.&&m<=15.?.35:.12;
  float w=clamp((nl+soft)/(1.+soft),0.,1.);
  vec3 c=a*(SUN*w*mix(.0,1.,sh)+SKY*(.55+.45*n.y)*mix(.35,1.,oc)+SUN*.10*max(-n.z*.4+n.x*.5,0.));
  c+=SUN*gl*.5*pow(max(dot(n,normalize(l-rd)),0.),60.)*sh+SKY*gl*.35*pow(1.-max(dot(n,-rd),0.),3.); c+=e;
#if W==3
  c+=vec3(.16,.08,.34)*.30*smoothstep(.4,1.,abs(sx)); if(m==3.) c=mix(c,vec3(.62,.52,.95),.35);
#elif W==4
  float rb=sin(sx*1.6+sy*1.5+sin(sy*2.1)*1.1); c+=(mix(vec3(.04,.55,.50),vec3(.50,.16,.90),.5+.5*sin(sy*1.7+sx)))*.13*smoothstep(.2,1.,rb);
#endif
#if W>=3
  if(m!=31.&&m!=3.){ float k0=floor(vOf(p.z)*10.); for(int i=min(int(uSeed),0);i<3;i++){ float k=clamp(k0+float(i-1),1.,8.); vec3 L=lampAt(k)+vec3(0,.2,0)-p; if(i>0&&k==clamp(k0+float(i-2),1.,8.)) continue; float r2=dot(L,L); c+=a*vec3(1.,.56,.20)*(W==4?1.15:1.25)*exp(-r2*9.)*(.35+.65*max(dot(n,normalize(L)),0.)); } }
#endif
  float ed=smoothstep(.34,.0,HH-abs(sy)); c=mix(c,vec3(.93,.91,1.),ed*ed*(m==3.?.55:.35)); if(HH-abs(sy)<.05) c=mix(vec3(.93,.91,1.),c,(HH-abs(sy))/.05);
  c=c/(1.+max(max(c.r,c.g),c.b)*.16)*1.12; o=vec4(c,1);
}`;
