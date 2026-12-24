// Pip the chameleon. uPose: 0 happy, 1 cheering, 2 worried. Pupils and eyelids are added by the game.
import { PROPS } from './prop.glsl.mjs';
const HEAD = PROPS.lantern.split('#define TILT')[0];
export const pipSrc = HEAD + `
uniform float uPose;
vec2 un(vec2 a, vec2 b){ return a.x<b.x?a:b; }
vec2 su(vec2 a, vec2 b, float k){ return vec2(smin(a.x,b.x,k), a.x<b.x?a.y:b.y); }
bool cheer(){ return uPose>.5&&uPose<1.5; } bool worry(){ return uPose>1.5; }
vec3 headSpace(vec3 p){ p-=vec3(0,.36,0); if(cheer()) p.yz*=rot(-.16); if(worry()) p.yz*=rot(.10); return p; }
float arm(vec3 p, float s){ vec3 a=vec3(.33*s,-.30,.10), b, c;
  if(cheer()){ b=vec3(.68*s,-.12,.18); c=vec3(.865*s,.26,.22); } else if(worry()){ b=vec3(.52*s,-.36,.32); c=vec3(.20*s,-.10,.66); } else { b=vec3(.50*s,-.52,.24); c=vec3(.17*s,-.50,.52); }
  float d=smin(caps(p,a,b,.105),caps(p,b,c,.092),.05); vec3 q=p-c, u=normalize(c-b), w=normalize(cross(u,vec3(0,0,1)));
  d=smin(d,length(q-u*.05)-.115,.05); d=smin(d,caps(p,c+u*.08,c+u*.20+w*.10*s,.058),.05); d=smin(d,caps(p,c+u*.08,c+u*.20-w*.10*s,.058),.05); return d; }
vec2 map(vec3 p){
  vec3 h=headSpace(p); vec2 d;
  float head=ell(h,vec3(.60,.45,.50)); head=smin(head,ell(h-vec3(0,-.12,.22),vec3(.50,.27,.40)),.22);
  vec3 k=h-vec3(0,.42,-.16); k.yz*=rot(.5); head=smin(head,ell(k,vec3(.25,.36,.30)),.26);     // the crest
  float ax=abs(h.x); vec3 e=vec3(ax,h.y,h.z)-vec3(.415,.17,.285); head=smin(head,length(e)-.255,.10);
  d=vec2(head,1.);
  float body=ell(p-vec3(0,-.50,-.05),vec3(.40,.45,.36)); d=su(d,vec2(body,2.),.14);
  float s=sign(p.x); float limbs=min(arm(p,1.),arm(p,-1.));
  vec3 f=vec3(abs(p.x),p.yz); limbs=min(limbs,smin(ell(f-vec3(.27,-.86,.18),vec3(.20,.13,.26)),ell(f-vec3(.30,-.70,.0),vec3(.20,.22,.24)),.1)); d=su(d,vec2(limbs,3.),.06);
  vec3 t=p-vec3(.80,-.52,-.18); float r=length(t.xy), a=atan(t.y,t.x), sp=9.;                 // curled tail
  for(int i=0;i<3;i++){ float th=a+PI+2.*PI*float(i); if(th>.0&&th<14.5){ float R=.40-.0265*th; sp=min(sp,length(vec2(r-R,t.z))-(.115-.0062*th)*smoothstep(-.15,.8,th)); } }
  sp=smin(sp,caps(p,vec3(.18,-.74,-.20),vec3(.62,-.86,-.19),.125),.10); d=su(d,vec2(sp*.8,4.),.08);
  vec3 ec=vec3(ax,h.y,h.z)-vec3(.452,.185,.40); d=un(d,vec2(length(ec)-.178,5.));               // eyeballs
  return vec2(d.x*.8,d.y); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
vec3 paint(vec3 p, vec3 n, vec3 v, float m){
  if(m==5.){ vec3 c=shade(p,n,v,Mat(vec3(.98,.98,1.),.05,0.,vec3(.30,.30,.32),.8)); return c; }
  vec3 h=headSpace(p); vec3 base=vec3(.115,.62,.035), dark=vec3(.012,.33,.075), pale=vec3(.62,.93,.12);
  vec3 c=base; float st;
  if(m==1.){ float ax=abs(h.x); vec2 e=vec2(ax,h.y)-vec2(.44,.18); float r=length(e);
    st=smoothstep(.10,.75,sin(h.y*13.+cos(h.x*5.)*1.4-1.2)*.5+.5)*smoothstep(.12,.36,h.y)*smoothstep(.30,.42,r); c=mix(c,dark,st*.8);
    c=mix(c,pale,smoothstep(-.02,-.26,h.y+.10*h.x*h.x)*.85);                                    // pale chin
    c=mix(c,mix(base,pale,.5),smoothstep(.29,.24,r)*.8); c=mix(c,dark*.9,smoothstep(.022,.008,abs(r-.232))*.75); 
    if(h.z>.05){ vec2 q=h.xy;
      if(cheer()){ float y0=-.055+.17*q.x*q.x; float top=q.y-y0, bot=length((q-vec2(0,-.05))/vec2(.29,.235))-1.; float mth=max(top,bot*.24);
        vec3 in_=mix(vec3(.22,.004,.02),vec3(1.,.16,.22),smoothstep(.03,-.03,length((q-vec2(0,-.255))/vec2(.17,.12))-1.)); c=mix(c,in_,smoothstep(.006,-.006,mth)); c=mix(c,dark*.5,smoothstep(.020,.006,abs(mth))); }
      else { float y0=worry()? -.185-.32*q.x*q.x+.022*sin(q.x*34.) : -.165+.62*q.x*q.x; float w=worry()?.20:.33; float l=abs(q.y-y0)/sqrt(1.+pow(1.24*q.x,2.)); l=max(l,(abs(q.x)-w));
        c=mix(c,dark*.32,smoothstep(.022,.010,l)); if(!worry()) c=mix(c,dark*.32,smoothstep(.024,.012,length(vec2(ax,q.y)-vec2(.335,-.090))-.010)); }
      c=mix(c,vec3(1.,.36,.20),.38*smoothstep(.10,.02,length(vec2(ax,q.y)-vec2(.44,-.135))));
      c=mix(c,dark*.6,smoothstep(.016,.008,length(vec2(ax,q.y)-vec2(.055,.035)))); }
  } else if(m==2.){ float bl=length((p.xy-vec2(0,-.52))/vec2(.27,.36)); st=smoothstep(.3,.8,sin(p.y*17.)*.5+.5); c=mix(c,dark,st*.7); c=mix(c,mix(pale,vec3(.90,1.,.35),.3+.3*sin(p.y*30.)),smoothstep(1.05,.93,bl)*step(0.,p.z)); }
  else if(m==4.){ vec3 t=p-vec3(.80,-.52,-.18); c=mix(c,dark,smoothstep(.35,.75,sin(atan(t.y,t.x)*6.)*.5+.5)*.8); }
  vec3 o=shade(p,n,v,Mat(c*1.25,.22,0.,c*.10,.45)); o+=pale*.22*pow(1.-max(dot(n,v),0.),3.); return o; }
void main(){
  vec2 uv=(gl_FragCoord.xy+uOff+uJit-.5*uRes)/uRes.y*uZoom; uv+=vec2(.12,-.03);
  vec3 ro=vec3(uv,3.), rd=vec3(0,0,-1); mat2 R=rot(.0); ro.xz*=R; rd.xz*=R;
  float t=0.; float mt=-1.; bool hit=false;
  for(int i=0;i<170;i++){ vec2 h=map(ro+rd*t); if(h.x<.0009){ hit=true; mt=h.y; break; } t+=h.x*.8; if(t>6.) break; }
  vec4 c=vec4(0); if(hit){ vec3 p=ro+rd*t, n=nrm(p); c=vec4(paint(p,n,-rd,mt),1.); } o=c;
}`;
