// The gems: a flat polished top, a rounded bevel around it, and cut facets seen through the top. sp: 3 = Boom Gem.
export const gemSrc = ({ kind, sp = 0 }) => `#version 300 es
precision highp float;
#define K ${kind}
#define BOOM ${sp ? 1 : 0}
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
float cutbox(vec2 p, vec2 b, float c){ p=abs(p)-b; p=(p.y>p.x)?p.yx:p.xy; p.y+=c; const float k=1.-sqrt(2.);
  if(p.y<0. && p.y+p.x*k<0.) return p.x; if(p.x<p.y) return (p.x+p.y)*sqrt(.5); return length(p); }
float drop(vec2 p, float r1, float r2, float h){ p.x=abs(p.x); float b=(r1-r2)/h, a=sqrt(1.-b*b), k=dot(p,vec2(-b,a));
  if(k<0.) return length(p)-r1; if(k>a*h) return length(p-vec2(0,h))-r2; return dot(p,vec2(a,b))-r1; }
float rhomb(vec2 p, vec2 b){ p=abs(p); float h=clamp((dot(b*vec2(1,-1),b)-2.*(p.x*b.x-p.y*b.y))/dot(b,b),-1.,1.);
  return length(p-.5*b*vec2(1.-h,1.+h))*sign(p.x*b.y+p.y*b.x-b.x*b.y); }

// "core" is the flat top with its sharp corners; the bevel of width RR around it rounds the outline. MID: where the inner cuts begin
#if K==0
  #define RR .25
  #define MID .185
  float core(vec2 p){ return heart((p+vec2(0,.80))/1.36)*1.36; }
#elif K==1
  #define RR .23
  #define MID .27
  float core(vec2 p){ return hexa(p*rot(PI/6.), .69); }
#elif K==2
  #define RR .20
  #define MID .20
  float core(vec2 p){ return star(p+vec2(0,.05), .87, .62); }
#elif K==3
  #define RR .24
  #define MID .25
  float core(vec2 p){ return cutbox(p, vec2(.62), .13); }
#elif K==4
  #define RR .25
  #define MID .22
  float core(vec2 p){ return drop(p+vec2(0,.25), .565, .015, .96); }
#else
  #define RR .22
  #define MID .22
  float core(vec2 p){ return rhomb(p, vec2(.71,.81)); }
#endif
const vec2 L2 = vec2(-.5145,.8575);         // the light comes from the upper left
vec2 dir(float deg){ float a=deg*PI/180.; return vec2(cos(a),sin(a)); }
vec2 grad(vec2 p){ const float e=.0015; return normalize(vec2(core(p+vec2(e,0))-core(p-vec2(e,0)), core(p+vec2(0,e))-core(p-vec2(0,e)))+vec2(1e-7,0)); }

// which way the flat cut under this point faces
vec2 pie(vec2 q, float a0, float a1, float a2){ // curved outlines are cut into slices, mirrored left and right; borders in degrees from straight up
  float a=atan(abs(q.x),q.y)*180./PI, m = a<a0 ? .5*a0 : a<a1 ? .5*(a0+a1) : a<a2 ? .5*(a1+a2) : .5*(a2+180.); vec2 d=dir(90.-m); return vec2(q.x<0.?-d.x:d.x,d.y); }
vec2 cut(vec2 p){
  #if K==0
    return pie(p-vec2(0,.04), 36., 78., 122.);
  #elif K==4
    return pie(p+vec2(0,.25), 48., 92., 136.);
  #elif K==2
    vec2 g=grad(p); float a=(floor(atan(g.y,g.x)/(PI/5.))+.5)*(PI/5.); return vec2(cos(a),sin(a)); // ten sides, five arms
  #else
    return grad(p);
  #endif
}
float glow(vec2 p){                         // brightness seen through the flat top, 0 to 1
  vec2 g=cut(p);
  if(-core(p)<MID) return .47-.38*dot(g,L2);         // outer cuts: the far side catches the light
  return .60-.19*dot(g,dir(152.));                   // inner cuts lie flatter
}
float softbox(vec3 d, vec3 c, vec2 s, float e){ // the mirror image of a rectangular studio light
  c=normalize(c); float k=dot(d,c); if(k<=0.) return 0.; vec3 u=normalize(cross(vec3(0,1,0),c)), v=cross(c,u), h=d/k-c; vec2 q=abs(vec2(dot(h,u),dot(h,v)))-s; return smoothstep(e,-e,max(q.x,q.y)); }

vec4 shade(vec2 p){
  float s=core(p), e=RR-s;                  // e: distance in from the outline
  if(e<0.){                                 // a soft shadow lifts the stone off the board
    float a=.50*smoothstep(.10,-.05,core(p+vec2(0,.055))-RR); return vec4(vec3(.012,.0,.045)*a,a); }
  vec2 g=grad(p); vec3 c;
  if(s<0.){
    float b=glow(p); const float w=.0095;   // thin bright lines where two cuts meet
    float dv=max(abs(glow(p+vec2(w,0))-glow(p-vec2(w,0))),abs(glow(p+vec2(0,w))-glow(p-vec2(0,w))));
    b+=.20*smoothstep(.015,.12,dv)-.20*dot(p,L2);    // deeper towards the light, brighter where it leaves
    c=mix(uDeep,uCol,smoothstep(.02,.54,b)); c=mix(c,uHot,smoothstep(.54,1.04,b));
#if BOOM
    float r=length(p), a=atan(p.y,p.x);     // the charge: a white-hot star burning inside
    float ray=pow(abs(cos(a*4.)),7.), ray2=pow(abs(cos(a*4.+PI*.5)),18.);
    c=mix(c,uHot,.55*exp(-r*r*5.)); c+=mix(uHot,vec3(1.),.55)*(1.9*exp(-r*r*34.)+1.35*ray*exp(-r*6.4)+.55*ray2*exp(-r*8.)+.16*exp(-r*2.4));
    c*=mix(.35,1.,smoothstep(0.,-.07,s));
#else
    c+=(uHot*.5+.5)*.60*smoothstep(-.030,-.006,s)*smoothstep(-.35,.95,dot(g,L2));    // the edge of the top catches the light
#endif
  } else {
#if BOOM
    float t=clamp(s/RR,0.,1.), sn=mix(-.55,.985,pow(t,.8)); vec3 n=vec3(g*sn,sqrt(1.-sn*sn)), r=reflect(vec3(0,0,-1),n);
    float h=r.y*.8-r.x*.35;                 // a gold setting: it mirrors a bright sky, a warm floor and a dark horizon
    c=mix(vec3(.62,.20,.010),vec3(1.,.56,.075),smoothstep(-.9,-.25,h)); c=mix(c,vec3(.50,.135,.004),smoothstep(-.22,.02,h)*(1.-smoothstep(.10,.30,h)));
    c=mix(c,vec3(1.,.74,.20),smoothstep(.12,.55,h)); c=mix(c,vec3(1.,.93,.62),.75*smoothstep(.62,.95,h));
    c+=vec3(1.,.97,.88)*(1.1*softbox(r,vec3(-.60,.86,.30),vec2(.62,.40),.05)+.6*softbox(r,vec3(.92,.42,.10),vec2(.16,.22),.06));
    c*=mix(.42,1.,smoothstep(0.,.050,e))*mix(.55,1.,smoothstep(0.,.045,s));
#else
    float t=clamp(s/RR,0.,1.), sn=mix(.26,.985,pow(t,.9)); vec3 n=vec3(g*sn,sqrt(1.-sn*sn)), r=reflect(vec3(0,0,-1),n);
    float l=dot(n,normalize(vec3(L2*.80,.60))), far=max(dot(g,-L2),0.);
    c=mix(uDeep*.80,uCol*1.03,smoothstep(-.42,.55,l));
    c=mix(c,uHot,.85*far*far*smoothstep(1.0,.45,t)*smoothstep(-.05,.35,t));          // light gathers in the far side of the bevel
    c=mix(c,mix(uCol,uHot,.75),.55*smoothstep(.55,.98,l));
    c+=vec3(1.,.99,.97)*(1.25*softbox(r,vec3(-.60,.86,.30),vec2(.62,.40),.05)+.55*softbox(r,vec3(.92,.42,.10),vec2(.16,.22),.06));
    c+=mix(vec3(.10,.07,.32),vec3(.65,.76,1.),.5+.5*r.y)*(.02+.30*pow(1.-n.z,4.));
    c*=mix(.36,1.,smoothstep(0.,.050,e));   // a darker rim gives a crisp outline
#endif
  }
  return vec4(c,1);
}
void main(){ o=shade((gl_FragCoord.xy+uOff+uJit-.5*uRes)/uRes.y*uZoom); }`;
export const GEMS = [                      // size: evens them out, so no shape looks bigger than another
  { name: 'ruby',     col: [1.00, 0.012, 0.040], deep: [0.34, 0.000, 0.030], hot: [1.00, 0.130, 0.120], size: 0.90 },
  { name: 'amber',    col: [1.00, 0.200, 0.003], deep: [0.50, 0.045, 0.000], hot: [1.00, 0.470, 0.040], size: 0.95 },
  { name: 'citrine',  col: [1.00, 0.610, 0.006], deep: [0.72, 0.250, 0.000], hot: [1.00, 0.930, 0.240], size: 0.96 },
  { name: 'emerald',  col: [0.02, 0.600, 0.065], deep: [0.00, 0.170, 0.045], hot: [0.27, 1.000, 0.170], size: 1.02 },
  { name: 'sapphire', col: [0.01, 0.230, 1.000], deep: [0.00, 0.032, 0.390], hot: [0.10, 0.700, 1.000], size: 0.96 },
  { name: 'amethyst', col: [0.46, 0.030, 0.950], deep: [0.12, 0.000, 0.350], hot: [0.88, 0.230, 1.000], size: 0.97 },
];

// The logo: glass letters traced with refraction, absorption and dispersion, with a white rim, a dark sticker edge and a soft shadow.
// Their outline comes from a distance field (uTex, made by rig.mjs) that also stores each letter's colour number.
export const logoSrc = `#version 300 es
precision highp float;
uniform vec2 uRes, uOff, uJit; uniform float uSeed, uZoom; uniform sampler2D uTex; vec3 gCol, gDeep, gHot; out vec4 o;
#define RR .030
vec2 tx(vec2 p){ vec2 s=vec2(textureSize(uTex,0)); vec2 q=(p*s.y*.5+s*.5)-.5, i=floor(q), f=q-i;
  #define T(a,b) texelFetch(uTex,ivec2(clamp(i+vec2(a,b),vec2(0),s-1.)),0)
  return vec2(mix(mix(T(0,0).x,T(1,0).x,f.x),mix(T(0,1).x,T(1,1).x,f.x),f.y),T(0,0).y); }
float shape(vec2 p){ return tx(p).x+.010; }
float map(vec3 p){
  float s=shape(p.xy), hz=.030+.085*smoothstep(0.,-.12,s); vec2 w=vec2(s,abs(p.z)-hz); float d=length(max(w,0.))+min(max(w.x,w.y),0.)-RR; // rounded pillow
  if(p.z<.02){ float t=max(-s,-RR*.7), a=(-p.z-.055-.95*t)/sqrt(1.+.95*.95), b=(-p.z-.09-.34*t)/sqrt(1.+.34*.34); d=max(d,max(a,b)); }    // the back is cut into facets
  return d; }
vec3 nrm(vec3 p){ vec2 e=vec2(.0045,0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx))); }
float softbox(vec3 d, vec3 c, vec2 s, float e){ // rectangular studio light
  c=normalize(c); float k=dot(d,c); if(k<=0.) return 0.; vec3 u=normalize(cross(vec3(0,1,0),c)), v=cross(c,u), h=d/k-c; vec2 q=abs(vec2(dot(h,u),dot(h,v)))-s; return smoothstep(e,-e,max(q.x,q.y)); }
vec3 env(vec3 d){ return mix(vec3(.10,.09,.16),vec3(.62,.66,.86),smoothstep(.1,1.,d.y*.5+.5))+vec3(1.,.98,.95)*9.*softbox(d,vec3(-.52,.72,.62),vec2(.40,.26),.05)+vec3(.85,.92,1.)*1.7*softbox(d,vec3(.80,-.25,.62),vec2(.10,.55),.08); }
vec3 back(vec3 d){ return mix(vec3(.35),vec3(2.15),smoothstep(-.9,.75,-d.y*.9+d.x*.35))+2.4*smoothstep(.80,.97,dot(d,normalize(vec3(.35,-.72,-.6)))); } // light coming through
float inside(vec3 ro, vec3 rd){ float t=.01; for(int i=0;i<70;i++){ float h=-map(ro+rd*t); if(h<.0008) break; t+=max(h*.85,.002); if(t>4.) break; } return t; }
float through(vec3 p, vec3 rd, vec3 n, float ior, float ab, int ch){
  vec3 d=refract(rd,n,1./ior); float path=0., k=1.;
  for(int b=0;b<4;b++){
    float t=inside(p-n*.004,d); p+=d*t; path+=t; vec3 m=-nrm(p), r=refract(d,m,ior);
    if(dot(r,r)>.5){ vec3 e = r.z<0. ? back(r) : env(r)*.6; return k*e[ch]*exp(-ab*path); }
    d=reflect(d,m); p+=m*.004; k*=.96; n=-m; }
  return k*back(d)[ch]*exp(-ab*path); }
vec4 glass(vec2 uv){
  vec3 ro=vec3(uv,3.), rd=vec3(0,0,-1); float t=0.; bool hit=false;
  for(int i=0;i<110;i++){ float h=map(ro+rd*t); if(h<.0007){hit=true;break;} t+=h*.85; if(t>5.) break; }
  if(!hit) return vec4(0);
  vec3 p=ro+rd*t, n=nrm(p); float nv=max(n.z,0.);
  vec3 ab=-log(max(gCol,vec3(.003)))*3.4, tr=vec3(through(p,rd,n,1.50,ab.x,0),through(p,rd,n,1.53,ab.y,1),through(p,rd,n,1.56,ab.z,2));
  tr*=1.45; tr=tr/(1.+max(max(tr.r,tr.g),tr.b)*.22);
  float e=RR-shape(p.xy), lit=.5+.5*dot(n,normalize(vec3(-.38,.80,.46)));
  vec3 body=mix(gDeep,gCol*1.12,smoothstep(.12,.90,lit)); body=mix(body,gHot,.60*smoothstep(.02,.10,e)*(.5-.5*n.y));
  vec3 c=mix(body,tr,.56); c=mix(gDeep*.62,c,smoothstep(-.004,.030,e)*.80+.20);
  float F=.035+.80*pow(1.-nv,5.); c=c*(1.-F)+env(reflect(rd,n))*F*.8;
  float k=dot(n,normalize(vec3(-.44,.66,.61)));                                      // a hard window highlight, its soft halo, and a bounce below
  c+=vec3(1.,.99,.97)*(.95*smoothstep(.952,.972,k)+.20*smoothstep(.80,.97,k))+.55*smoothstep(.988,.995,dot(n,normalize(vec3(.50,.56,.66))));
  return vec4(c+gHot*.70*pow(max(dot(n,normalize(vec3(.42,-.74,.42))),0.),9.),1); }
void main(){
  vec3 COL[8]=vec3[8](vec3(1.,.012,.045),vec3(1.,.215,.003),vec3(1.,.66,.006),vec3(.02,.74,.07),vec3(.01,.30,1.),vec3(.46,.03,.95),vec3(1.,.05,.42),vec3(1.));
  vec3 DEEP[8]=vec3[8](vec3(.30,0.,.03),vec3(.46,.045,0.),vec3(.58,.19,0.),vec3(0.,.19,.05),vec3(0.,.03,.33),vec3(.10,0.,.31),vec3(.34,0.,.13),vec3(.1));
  vec3 HOT[8]=vec3[8](vec3(1.,.20,.16),vec3(1.,.56,.08),vec3(1.,.95,.28),vec3(.55,1.,.20),vec3(.14,.82,1.),vec3(.98,.40,1.),vec3(1.,.42,.80),vec3(1.));
  vec2 uv=(gl_FragCoord.xy+uOff+uJit-.5*uRes)/uRes.y*2.; vec2 f=tx(uv);
  int id=int(f.y+.5); gCol=COL[id]; gDeep=DEEP[id]; gHot=HOT[id];
  vec4 c=vec4(vec3(.015,.0,.05),1.)*.55*smoothstep(.135,.02,tx(uv+vec2(-.012,.050)).x);
  c=mix(c,vec4(mix(vec3(.060,.010,.20),vec3(.17,.045,.50),smoothstep(-.8,.8,uv.y)),1.),smoothstep(.004,-.004,f.x-.088));
  c=mix(c,vec4(mix(vec3(.60,.58,.92),vec3(1.),smoothstep(-.6,.5,uv.y+f.x*4.)),1.),smoothstep(.004,-.004,f.x-.048));
  if(f.x<.03&&id<7){ vec4 g=glass(uv); c=mix(c,g,g.a); }
  o=c;
}`;
const SHRINK = .965, UP = .026;             // room for the shadow; pack.py places the orb with the same numbers
export const LOGO = { w: 2200, h: 1600, letters: [
  { ch: 'P', x: -.93, y: .37, size: .78, rot: .17, id: 0 }, { ch: 'r', x: -.46, y: .44, size: .78, rot: .09, id: 1 }, { ch: 'i', x: -.115, y: .56, size: .78, rot: .03, id: 2 },
  { ch: 's', x: .205, y: .485, size: .78, rot: -.05, id: 3 }, { ch: 'm', x: .80, y: .385, size: .78, rot: -.14, id: 4 },
  { ch: 'P', x: -.72, y: -.40, size: 1.05, rot: .08, id: 6 }, { ch: 'p', x: .74, y: -.50, size: 1.05, rot: -.08, id: 5 }, { circle: .272, x: .02, y: -.455, id: 7 } ]
  .map(l => ({ ...l, x: l.x * SHRINK, y: l.y * SHRINK + UP, size: l.size * SHRINK, circle: l.circle && l.circle * SHRINK })) };
