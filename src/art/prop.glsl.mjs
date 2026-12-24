// Everything on the board that is not a gem: painted materials, soft shadows, same studio light.
const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes, uOff, uJit; uniform float uSeed, uZoom, uP; out vec4 o;
const float PI = 3.14159265;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float box2(vec2 p, vec2 b, float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
float caps(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r; }
float torus(vec3 p, float R, float r){ return length(vec2(length(p.xy)-R,p.z))-r; }
float ell(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float cyl(vec3 p, float r, float h, float e){ vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+e; return length(max(d,0.))+min(max(d.x,d.y),0.)-e; }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return .5*noise(p)+.25*noise(p*2.03)+.125*noise(p*4.1)+.0625*noise(p*8.3); }
vec2 map(vec3 p);
vec3 nrm(vec3 p){ vec2 e=vec2(.0015,0); return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)); }
float softbox(vec3 d, vec3 c, vec2 s, float e){ float k=dot(d,c); if(k<=0.) return 0.; vec3 u=normalize(cross(vec3(0,1,0),c)), v=cross(c,u), h=d/k-c; vec2 q=abs(vec2(dot(h,u),dot(h,v)))-s; return smoothstep(e,-e,max(q.x,q.y)); }
vec3 env(vec3 d){
  vec3 c=mix(vec3(.10,.08,.17), vec3(.60,.66,.90), smoothstep(.0,1.,d.y*.5+.5));
  c+=vec3(1.,.98,.94)*6.*softbox(d,normalize(vec3(-.52,.72,.62)),vec2(.40,.28),.05);
  c+=vec3(.8,.9,1.)*1.6*softbox(d,normalize(vec3(.80,-.2,.62)),vec2(.10,.5),.08); return c; }
const vec3 KEY = vec3(-.46,.68,.57);
float shadow(vec3 p, vec3 l){ float r=1.,t=.03; for(int i=0;i<34;i++){ float h=map(p+l*t).x; r=min(r,9.*h/t); t+=clamp(h,.02,.12); if(r<.01||t>2.2) break; } return clamp(r,0.,1.); }
float ao(vec3 p, vec3 n){ float a=0.,k=1.; for(int i=1;i<6;i++){ float h=.045*float(i); a+=(h-map(p+n*h).x)*k; k*=.75; } return clamp(1.-1.7*a,0.,1.); }
// base colour, roughness (0 mirror, 1 chalk), metal, glow
struct Mat { vec3 c; float r, m; vec3 e; float sss; };
vec3 shade(vec3 p, vec3 n, vec3 v, Mat m){
  vec3 l=normalize(KEY); float nl=dot(n,l), sh=shadow(p+n*.004,l), a=ao(p,n), nv=max(dot(n,v),0.);
  float wrap=clamp((nl+m.sss)/(1.+m.sss),0.,1.);
  vec3 dif=m.c*(vec3(1.,.96,.90)*1.02*wrap*mix(1.,sh,.8)+mix(vec3(.10,.06,.17),vec3(.24,.27,.40),n.y*.5+.5)*a+vec3(.5,.4,.6)*.14*max(dot(n,normalize(vec3(.7,-.4,.4))),0.));
  vec3 r=reflect(-v,n); float F=mix(.04,1.,m.m); F+=(1.-F)*pow(1.-nv,5.)*(1.-m.r*.8);
  vec3 sp=env(normalize(mix(r,n,m.r*.35)))*mix(1.,.25,m.r)*a; float hl=pow(max(dot(n,normalize(l+v)),0.),mix(260.,14.,m.r))*mix(1.9,.18,m.r)*sh;
  vec3 metal=m.c*(.30+.95*smoothstep(-.25,.75,r.y)*mix(.6,1.,sh)); return mix(dif,metal*.62,m.m)+mix(vec3(1.),m.c,m.m*.8)*(sp*F*mix(1.,.38,m.m)+hl)+m.e; }
`;
const MAIN = (extra = '') => `
void main(){
  vec2 uv=(gl_FragCoord.xy+uOff+uJit-.5*uRes)/uRes.y*uZoom; vec3 ro=vec3(uv,3.), rd=vec3(0,0,-1);
  ${CAM}
  float t=0., mt=-1.; bool hit=false; float glow=0.;
  for(int i=0;i<150;i++){ vec2 h=map(ro+rd*t); if(h.x<.0009){ hit=true; mt=h.y; break; } t+=h.x*.7; if(t>6.) break; }
  vec4 c=vec4(0);
  if(hit){ vec3 p=ro+rd*t, n=nrm(p); c=vec4(paint(p,n,-rd,mt),1.); }
  ${extra}
  o=c;
}`;
const CAM = `#ifdef TILT
  ro.yz*=rot(TILT); rd.yz*=rot(TILT);
  #endif
  #ifdef PAN
  ro.xz*=rot(PAN); rd.xz*=rot(PAN);
  #endif`;
const P = {};

/* Prism Orb: a glass ball with the whole rainbow curled up inside */
P.orb = HEAD + `
vec2 map(vec3 p){ return vec2(length(p)-1.,0.); }
vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){
  vec3 d=refract(-v,n,1./1.35), c=vec3(0); float T=1., t=.02;
  float a0=fract(uSeed*.618);
  for(int i=0;i<46;i++){                      // march through the coloured swirl
    vec3 q=p+d*(t+a0*.045); float r=length(q); if(r>1.) break;
    float a=atan(q.y,q.x), sw=a/(2.*PI)+r*.42+uP;
    float arm=.5+.5*cos((a+r*3.6)*3.+q.z*2.);
    float den=smoothstep(1.,.62,r)*(.55+3.2*pow(arm,2.5));
    vec3 col=pow(hue(fract(sw)),vec3(1.7))*(.55+1.0*arm)+.015;
    float al=1.-exp(-den*.15); c+=T*al*col; T*=1.-al; t+=.045;
  }
  c+=T*vec3(.16,.10,.36);
  float r=length(p.xy); c+=vec3(1.)*1.7*exp(-r*r*34.)+vec3(1.,.95,1.)*.16*exp(-r*r*6.);
  float nv=max(dot(n,v),0.), F=.05+.9*pow(1.-nv,4.);
  c=mix(c,vec3(.10,.04,.30),.55*smoothstep(.86,1.,r)); c=c*(1.-F)+env(reflect(-v,n))*F;
  float k=dot(n,normalize(vec3(-.44,.66,.61))); c+=vec3(1.)*(1.1*smoothstep(.955,.975,k)+.22*smoothstep(.8,.97,k));
  c+=vec3(1.)*.7*smoothstep(.985,.993,dot(n,normalize(vec3(.55,.45,.70)))); c+=vec3(1.,.8,1.)*.55*pow(max(dot(n,normalize(vec3(.35,-.78,.42))),0.),10.);
  return c; }
` + MAIN();

/* Arrow painted on Line Blasters (turned a quarter for vertical ones) */
P.arrow = HEAD + `
float arrow(vec2 p){ p=abs(p); float shaft=box2(p,vec2(.42,.085),.03);
  vec2 q=p-vec2(.36,0); float head=max(dot(q,normalize(vec2(1.,1.05)))-.235,-q.x); return min(shaft,head); }
vec2 map(vec3 p){ float d=arrow(p.xy)-.012; vec2 w=vec2(d+.045,abs(p.z)-.10+.045); return vec2(length(max(w,0.))+min(max(w.x,w.y),0.)-.045,0.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){ return shade(p,n,v,Mat(vec3(.95,.96,1.),.12,0.,vec3(.42),.6)); }
` + MAIN(`float sh=arrow(uv+vec2(-.015,.035)); if(!hit) c=vec4(vec3(.02,.0,.06),1.)*.62*smoothstep(.10,-.02,sh); c.rgb*=c.a>.99?1.:1.;`);

/* One firefly wing; the game mirrors and flaps it */
P.wing = HEAD + `
vec2 map(vec3 p){ return vec2(9.,0.); } vec3 paint(vec3 p, vec3 n, vec3 v, float m){ return vec3(0); }
float petal(vec2 p, float a, vec2 r){ p*=rot(a); p.x-=r.x; return (length(p/r)-1.)*min(r.x,r.y); }
` + MAIN(`{ vec2 q=uv+vec2(.92,.22); float w1=petal(q,-.72,vec2(.80,.36)), w2=petal(q,-.02,vec2(.55,.26)), d=min(w1,w2);
  float r=length(q), a=atan(q.y,q.x), vein=smoothstep(.75,1.,abs(cos(a*11.)))*.35+smoothstep(.8,1.,abs(cos(r*13.)))*.12;
  float in_=smoothstep(.012,-.012,d), rim=smoothstep(-.10,-.0,d);
  vec3 col=mix(vec3(.55,.86,1.),vec3(1.),rim*.8)+vein; float al=in_*(.74+.26*rim+.2*vein); al=min(al,1.);
  col+=vec3(.5)*smoothstep(.25,-.1,abs(q.y-.62*q.x-.16))*in_; c=vec4(col*al,al); }`);

/* Lantern */
P.lantern = HEAD + `
#define TILT -.22
vec2 un(vec2 a, vec2 b){ return a.x<b.x?a:b; }
vec2 map(vec3 p){
  p.y+=.10; vec3 q=p; vec2 d=vec2(1e3,0.);
  float a=atan(p.z,p.x), k=PI/3., b=mod(a+PI/6.,k)-k*.5; vec3 h=vec3(cos(b)*length(p.xz),p.y,sin(b)*length(p.xz));
  float bulge=.50+.10*cos(p.y*2.1);
  d=un(d,vec2(smax(h.x-bulge,abs(p.y)-.46,.05),2.));                                   // glass
  d=un(d,vec2(box(h-vec3(bulge+.01,0,k*.0),vec3(.03,.48,.03),.02)+0.,9.));
  vec3 e=vec3(cos(k*.5)*length(p.xz),0,0); float b2=mod(a,k)-k*.5; vec3 g=vec3(cos(b2)*length(p.xz),p.y,sin(b2)*length(p.xz));
  d=un(d,vec2(length(vec2(g.x-bulge/cos(PI/6.)+.015,g.z))-.05+max(0.,abs(p.y)-.46),1.)); // brass posts
  d=un(d,vec2(cyl(p-vec3(0,-.55,0),.60,.085,.05),1.)); d=un(d,vec2(cyl(p-vec3(0,-.70,0),.46,.07,.05),1.));
  d=un(d,vec2(cyl(p-vec3(0,.52,0),.60,.07,.05),1.));
  float roof=smax(length(p.xz)-(.60-1.05*(p.y-.56)),abs(p.y-.72)-.17,.06); d=un(d,vec2(roof*.7,3.));
  d=un(d,vec2(length(p-vec3(0,.93,0))-.09,1.)); d=un(d,vec2(torus(p-vec3(0,1.07,0),.16,.045),1.));
  return d; }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){
  if(m==2.){ vec2 f=p.xy+vec2(0,.16); float r=length(f*vec2(1.25,.92)); 
    float flame=length(vec2(f.x*(1.6+1.5*smoothstep(-.1,.45,f.y)),f.y-.02))-.0;
    vec3 c=mix(vec3(.92,.20,.012),vec3(1.,.62,.10),smoothstep(.62,.1,r))*.95+vec3(1.,.62,.16)*.8*exp(-r*r*10.);
    c=mix(c,vec3(1.6,1.5,1.05),smoothstep(.27,.17,flame)); float k=dot(n,normalize(vec3(-.5,.45,.74))); 
    c+=vec3(1.)*.7*smoothstep(.93,.97,k); c+=env(reflect(-v,n))*.05; return c; }
  if(m==3.) return shade(p,n,v,Mat(vec3(.90,.035,.10),.18,0.,vec3(.05,.0,.0),.3));
  return shade(p,n,v,Mat(vec3(1.,.50,.07),.16,.8,vec3(.03,.012,.0),.2)); }
` + MAIN();

/* Geode: rock that cracks open to show crystals. uP = layers left */
P.geode = HEAD + `
float rock(vec3 p){
  float d=box(p,vec3(.92,.92,.52),.34); vec3 q=p*1.35+7.*uP; vec3 i=floor(q), f=fract(q); float m1=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z), o2=h33(i+g); m1=min(m1,length(g+o2-f)); }
  return d+.16*(m1-.45)-.05*fbm(p*4.); }
float crack(vec2 p){ float a=atan(p.y,p.x), r=length(p); float w=.10*sin(a*3.+1.)+.07*sin(a*7.)+.05*noise(vec3(p*9.,2.)); return abs(sin(a*2.5+w*6.+r*1.3)); }
float cryst(vec3 p){ float d=9.; for(int i=0;i<9;i++){ float a=float(i)*2.4, r=.07+.055*float(i); vec3 q=p-vec3(cos(a)*r,sin(a)*r,-.05);
    q.xz*=rot(cos(a)*.55); q.yz*=rot(-sin(a)*.55); q.xy*=rot(a); float s=.115-.004*float(i), H=.46-.030*float(i);
    float hx=max(abs(q.x)*.866+abs(q.y)*.5,abs(q.y))-s; d=min(d,max(max(hx,abs(q.z)-H-.2),(q.z-H+(abs(q.x)+abs(q.y))*.95)*.72)); } return d; }
vec2 map(vec3 p){
  float d=rock(p);
  if(uP>2.5) return vec2(d*.8,1.);
  if(uP>1.5){ float c=crack(p.xy); d=smax(d,-(c-.10-.05*length(p.xy))*.35-.0+.0-(.52-p.z)*0.+(-.02),.03); d=max(d,-1e3); return vec2(d*.6,1.); }
  float r=length(p.xy*vec2(1.,1.08))+.07*sin(atan(p.y,p.x)*5.+1.)+.04*sin(atan(p.y,p.x)*11.);
  float bowl=length(vec3(p.xy*vec2(1.,1.08),p.z-.72)*vec3(1.,1.,1.1))-.74+.05*sin(atan(p.y,p.x)*7.);
  d=smax(d,-bowl,.05); float k=cryst(p-vec3(0,0,-.02)); return k<d?vec2(k*.75,2.):vec2(d*.7,bowl<.035?3.:1.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){
  if(m==2.){ float F=pow(1.-max(dot(n,v),0.),3.); vec3 c=mix(vec3(.42,.03,.85),vec3(1.,.22,.95),smoothstep(-.1,.45,p.z)); vec3 r=reflect(-v,n);
    return c*(.45+.75*max(dot(n,normalize(KEY)),0.))+vec3(.30,.06,.45)+env(r)*(.10+.5*F)+vec3(1.)*.6*smoothstep(.90,.97,dot(n,normalize(vec3(-.4,.6,.7)))); }
  float g=fbm(p*3.+3.); vec3 b=mix(vec3(.13,.125,.22),vec3(.36,.35,.50),g*1.5);
  if(m==3.) b=mix(vec3(.62,.42,.95),vec3(.22,.05,.46),smoothstep(.5,.1,p.z));
  vec3 c=shade(p,n,v,Mat(b,.75,0.,vec3(0),.15));
  if(uP<2.5&&uP>1.5){ float k=crack(p.xy); c=mix(vec3(1.25,.28,1.9),c,smoothstep(.02,.15,k-.03*length(p.xy))); }
  return c; }
` + MAIN();

/* Gloom: the thing that drank the colours. Eyes are drawn by the game so they can blink */
P.gloom = HEAD + `
vec2 map(vec3 p){ float d=ell(p+vec3(0,.06,0),vec3(.86,.78,.62));
  for(int i=0;i<7;i++){ float a=float(i)*.9+.35; vec3 c=vec3(cos(a)*.62,sin(a)*.52-.08,.05*sin(a*3.)); d=smin(d,length(p-c)-.30-.05*sin(float(i)*2.3),.22); }
  d=smin(d,length(p-vec3(-.38,.70,0.))-.12,.26); d=smin(d,length(p-vec3(.30,.74,0.))-.14,.26); d-=.02*sin(p.x*9.+p.y*5.)*sin(p.y*8.); return vec2(d*.85,1.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){ float F=pow(1.-max(dot(n,v),0.),2.6);
  vec3 c=shade(p,n,v,Mat(mix(vec3(.022,.010,.060),vec3(.085,.032,.19),smoothstep(-.6,.8,p.y)),.10,0.,vec3(0),.3));
  c+=vec3(.42,.14,.95)*F*1.1; c+=vec3(1.)*.55*smoothstep(.950,.975,dot(n,normalize(vec3(-.44,.66,.61)))); return c; }
` + MAIN();

/* Chain across a gem */
P.chain = HEAD + `
float link(vec3 p, float L, float R, float r){ p.x-=clamp(p.x,-L,L); return length(vec2(length(p.xy)-R,p.z))-r; }
float strand(vec3 p){ float s=.335, i=clamp(floor(p.x/s+.5),-4.,4.); float d=9.;
  for(int k=-1;k<=1;k++){ float j=clamp(i+float(k),-4.,4.); vec3 q=p-vec3(j*s,0,0); if(mod(abs(j),2.)>.5) q.yz=q.zy; d=min(d,link(q,.085,.115,.047)); } return d-.012; }
vec2 map(vec3 p){ p.z+=.12*dot(p.xy,p.xy); vec3 a=p, b=p; a.xy*=rot(PI/4.); b.xy*=rot(-PI/4.); b.z-=.10; a.z+=.04; 
  float d=min(strand(a),strand(b)); vec3 q=p-vec3(0,-.03,.16); float body=box(q,vec3(.25,.21,.11),.07); float sh=torus(q-vec3(0,.20,0),.145,.042); sh=max(sh,-(q.y-.15));
  if(body<d&&body<sh) return vec2(body,2.); return sh<d?vec2(sh,1.):vec2(d*.9,1.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){
  if(m==2.){ float hole=min(length(p.xy-vec2(0,-.0))-.045,box2(p.xy-vec2(0,-.075),vec2(.018,.05),.0)); vec3 c=shade(p,n,v,Mat(vec3(1.,.50,.06),.18,.75,vec3(.04,.015,0),.2)); return mix(vec3(.05,.02,.01),c,smoothstep(-.005,.012,hole)); }
  return shade(p,n,v,Mat(vec3(.72,.78,.95),.16,.8,vec3(.03,.03,.06),.2)); }
` + MAIN();

/* Glass tile under a gem. uP = layers */
P.glass = HEAD + `
vec2 map(vec3 p){ return vec2(9.,0.); } vec3 paint(vec3 p, vec3 n, vec3 v, float m){ return vec3(0); }
` + MAIN(`{ float d=box2(uv,vec2(.955),.22), rim=smoothstep(-.16,-.02,d), in_=smoothstep(.012,-.012,d);
  float fr=.5+.5*sin(uv.x*2.1+uv.y*3.3+uP*2.)*cos(uv.y*1.7-uv.x*1.2);
  vec3 col=mix(vec3(.24,.58,.95),vec3(.62,.88,1.),.55*fr+.45*rim); float al=(uP>1.5?.78:.50)+.10*fr;
  vec2 g=normalize(vec2(dFdx(d),dFdy(d))+1e-5); float ed=smoothstep(-.10,-.035,d); float li=dot(g,normalize(vec2(-.6,.8)));
  col+=ed*(li>0.?1.3*li:.30*li); al=mix(al,.97,ed*.75);
  float streak=smoothstep(.10,.0,abs(uv.x+uv.y*.9-.10))*.30+smoothstep(.05,.0,abs(uv.x+uv.y*.9+.22))*.24; col+=streak; al+=streak*.6;
  if(uP>1.5){ col=mix(col,vec3(.90,.98,1.),.30); vec2 q=abs(uv); float x=min(abs(q.x-q.y*.35-.30),abs(q.y-q.x*.35-.30)); col+=.55*smoothstep(.035,.0,x)*smoothstep(.0,.5,length(uv)); }
  al=clamp(al,0.,1.)*in_; c=vec4(col*al,al); }`);

/* Gold star for results and the map */
P.star = HEAD + `
#define TILT -.10
float star(vec2 p, float r, float rf){ const vec2 k1=vec2(.809016994,-.587785252), k2=vec2(-k1.x,k1.y); p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r;
  vec2 ba=rf*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
vec2 map(vec3 p){ float s=star(p.xy+vec2(0,.05),.84,.60); vec2 w=vec2(s,abs(p.z)-.06-.34*smoothstep(0.,-.62,s)); return vec2((length(max(w,0.))+min(max(w.x,w.y),0.)-.20)*.8,1.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){ float k=dot(n,normalize(vec3(-.44,.66,.61))); vec3 c=shade(p,n,v,Mat(vec3(1.,.56,.010),.12,.25,vec3(.20,.075,0),.6));
  c+=vec3(1.,.9,.6)*.8*smoothstep(.95,.975,k); return c; }
` + MAIN();

/* Booster: mallet */
P.hammer = HEAD + `
#define PAN -.42
#define TILT -.18
vec2 un(vec2 a, vec2 b){ return a.x<b.x?a:b; }
vec2 map(vec3 p){ p.xy*=rot(-.62); p.y-=.06; vec2 d=vec2(caps(p,vec3(0,-1.02,0),vec3(0,.30,0),.105),1.); d=un(d,vec2(length(p-vec3(0,-1.05,0))-.15,2.));
  vec3 q=(p-vec3(0,.46,0)).yxz; d=un(d,vec2(cyl(q,.36,.50,.07),3.)); d=un(d,vec2(cyl(vec3(q.x,abs(q.y)-.47,q.z),.41,.085,.05),2.)); return d; }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){ if(m==1.) return shade(p,n,v,Mat(vec3(.52,.20,.06),.35,0.,vec3(0),.2)); if(m==2.) return shade(p,n,v,Mat(vec3(1.,.50,.07),.16,.8,vec3(.03,.012,0),.2));
  return shade(p,n,v,Mat(vec3(1.,.015,.12),.08,0.,vec3(.07,0,.01),.4)); }
` + MAIN();

/* Booster: free swap, two curved arrows */
P.swap = HEAD + `
#define TILT -.12
float half1(vec3 p){ float R=.66; float a=atan(p.y,p.x); float d=torus(p,R,.150); float cut=min(a-.42,2.75-a); d=max(d,-cut*R);
  vec3 q=p; q.xy-=R*vec2(cos(.42),sin(.42)); q.xy*=rot(-(.42-PI/2.)-.18); float hd=max(max(dot(vec2(abs(q.x),q.y),normalize(vec2(.95,.80)))-.24,-q.y-.02),abs(q.z)-.13)-.045; return min(d,hd); }
vec2 map(vec3 p){ float a=half1(p), b=half1(vec3(-p.xy,p.z)); return a<b?vec2(a*.8,1.):vec2(b*.8,2.); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){ Mat k=Mat(vec3(.01,.62,.95),.08,0.,vec3(0,.05,.09),.5); if(m==2.) k=Mat(vec3(1.,.27,.01),.08,0.,vec3(.09,.02,0),.5); return shade(p,n,v,k); }
` + MAIN();

export const PROPS = P;
