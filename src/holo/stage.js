import { V, M, clamp, rng } from './rig.js';
// WebGL2 renderer: hologram surfaces, light particles, table, cards, trails, shield dome, glow.
const SH = {};
SH.noise = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
SH.skin = `uniform mat4 uB[20];uniform mat4 uVP;uniform float uT,uSide,uGlitch,uMir,uJel;uniform vec4 uHit;uniform float uRise,uDis;
in vec3 aP,aN;in vec4 aM0,aI,aW;
#define aM (aM0*vec4(2.,4.,2.,2.))
vec3 skin(out vec3 n){mat4 m=uB[int(aI.x)]*aW.x+uB[int(aI.y)]*aW.y+uB[int(aI.z)]*aW.z+uB[int(aI.w)]*aW.w;vec3 p=(m*vec4(aP,1.)).xyz;n=mat3(m)*aN;
 float c=aM.w;p+=c*c*vec3(sin(uT*2.3+aP.z*5.+aP.y*3.)*.035,0.,cos(uT*1.9+aP.y*4.+aP.x*5.)*.022);p.y=max(p.y,.006+.01*c);
 if(uJel>.5){float jw=smoothstep(.1,1.,p.y);p.x+=jw*.022*sin(uT*7.+p.y*6.);p+=normalize(n)*.010*(1.+sin(uT*5.+p.y*9.+p.z*7.));}
 p.x*=uSide;n.x*=uSide;float b=floor(p.y*26.);p.x+=uGlitch*(h3(vec3(b,floor(uT*22.),3.))-.5)*step(.72,h3(vec3(b,floor(uT*14.),7.)))*.3;return p;}
float dieAt(vec3 w,vec3 r){return length(w-uHit.xyz)*.62+vn(r*9.)*.32+vn(r*31.)*.1;}`;
SH.figV = `#version 300 es
precision highp float;${SH.noise}${SH.skin}
out vec3 vW,vN,vR;out vec3 vM;out float vCl;invariant gl_Position;
void main(){vec3 n;vec3 p=skin(n);vW=p;vN=n;vR=aP;vM=aM.xyz;vCl=aM.w;if(uMir>.5)p.y=-p.y;gl_Position=uVP*vec4(p,1.);}`;
SH.figF = `#version 300 es
precision highp float;${SH.noise}
uniform vec3 uEye,uA,uC,uKey;uniform vec4 uHit;uniform float uT,uRise,uDis,uLook,uGain,uMir,uPre,uHurt,uCharge,uFx,uSc;in float vCl;in vec3 vW,vN,vR,vM;out vec4 o;
float dieAt(vec3 w,vec3 r){return length(w-uHit.xyz)*.62+vn(r*9.)*.32+vn(r*31.)*.1;}
void main(){
 float edge=0.;
 if(uRise<2.6){float n=vn(vR*14.)*.16;float y=vW.y+n;if(y>uRise)discard;edge+=smoothstep(.16,0.,uRise-y)*1.5;}
 if(uDis>0.){float d=dieAt(vW,vR);if(d<uDis)discard;edge+=smoothstep(.1,0.,d-uDis)*2.;}
 if(uPre>.5){o=vec4(0);return;}
 vec3 e=uEye;if(uMir>.5)e.y=-e.y;vec3 v=normalize(e-vW),n=normalize(vN);if(dot(n,v)<0.)n=-n;
 float nv=max(dot(n,v),0.);nv=mix(nv,max(nv,.42),step(.02,vCl));float f=pow(max(0.,1.-nv),2.4),k=max(dot(n,normalize(uKey)),0.),sp=pow(max(dot(reflect(-v,n),normalize(uKey)),0.),26.);
 float pat=1.;
 if(vM.y>.5&&vM.y<1.5){vec2 q=vec2(vR.y*9.,(atan(vR.z,vR.x)+vR.z*4.)*2.6);vec2 g=abs(fract(vec2(q.x+q.y,q.x-q.y))-.5);float l=min(g.x,g.y);pat=.72+.85*smoothstep(.07,.03,l)+.35*step(.5,fract((floor(q.x+q.y)+floor(q.x-q.y))*.5));}
 else if(vM.y>1.5&&vM.y<2.5){vec2 q=vec2(vR.y*70.,(vR.x+vR.z)*60.);q.y+=step(1.,mod(q.x,2.))*.5;pat=.6+.8*smoothstep(.45,.2,length(fract(q)-.5));}
 else if(vM.y>2.5&&vM.y<3.5){pat=.55+1.1*pow(vn(vec3(vR.x*30.,vR.y*16.,vR.z*46.)),1.6);}
 else if(vM.y>3.5){vec2 q=vec2(vR.y*4.5,vR.z*6.);vec2 g=abs(fract(vec2(q.x+q.y,q.x-q.y))-.5);pat=.8+.55*smoothstep(.05,.02,min(g.x,g.y));}
 float ht=clamp(vW.y/1.95,0.,1.);vec3 base=mix(uA,uC,clamp(vM.x,0.,1.));
 vec3 c,hi=mix(base,vec3(1),.35),wh=mix(base,vec3(1),.7);float al=0.,L=clamp(k*.85+.12+.1*n.y,0.,1.);vec2 sc=gl_FragCoord.xy*uSc;
 vec3 gl=base*(.07+.33*k*pat+.05*pat)+hi*f*1.25+wh*sp*.75+base*vM.z*1.7; // the plain glass every finish starts from
 if(uFx<.5){float s=sin(vW.y*150.-uT*5.);c=gl*(.80+.20*smoothstep(-.4,.7,s));}
 else if(uFx<1.5){float w=vn(vR*7.+vec3(0,uT*.10,0))*.6+vn(vR*19.)*.4,b=smoothstep(.36,.62,w),e=smoothstep(.07,.0,abs(w-.49));vec3 pig=mix(uA,mix(uC,uA.zxy,.35),b);
  c=pig*(.10+.46*L)*(.55+.9*w)+mix(pig,vec3(1),.3)*e*.30+hi*f*.95+wh*sp*.35+base*vM.z*1.3;al=.25;}
 else if(uFx<2.5){float an=atan(n.z,n.x),fl=abs(fract(vR.y*7.+abs(vR.z)*5.)-.5)*2.,st=floor(L*4.)/4.;c=base*(.05+.62*st*st+.22*smoothstep(.55,1.,fl)*L)+wh*smoothstep(.90,.97,fl)*(.16+.5*L)+hi*pow(max(0.,1.-nv),3.5)*1.1+wh*pow(sp,.6)*.9+base*vM.z*1.2;al=.35;}
 else if(uFx<3.5){float v1=vn(vec3(vW.x*3.,vW.y*2.-uT*.35,vW.z*3.));c=base*(.03+.16*L*pat)+hi*pow(max(0.,1.-nv),1.5)*(.35+.9*v1)+base*vM.z*1.1+wh*sp*.2;c*=mix(.12,1.,smoothstep(.0,.95,vW.y+.25*v1));}
 else if(uFx<4.5){float gr=vn(vec3(vR.x*8.,vR.y*3.,vR.z*70.)),st=step(.34,L)*.5+step(.68,L+.10*gr)*.5;c=mix(uA,uC,clamp(vM.x+.0,0.,1.))*(.10+.52*st)*(.8+.35*gr);float br=smoothstep(.38,.22,nv+.16*vn(vR*24.));c=mix(c,vec3(.95,.90,.80)*.95,br*.85);c+=base*vM.z*.9;al=.62;}
 else if(uFx<5.5){vec3 q=normalize(floor(n*2.2+.5)+1e-3);float d=max(dot(q,normalize(uKey)),0.)*.75+.12+.13*q.y;c=base*(.06+.72*d)+hi*step(nv,.30)*.55+base*vM.z*.9;al=.6;}
 else if(uFx<6.5){vec3 r=reflect(-v,n);float env=smoothstep(-.1,.05,r.y)*.35+smoothstep(.42,.5,r.y)*.65-.55*smoothstep(.62,.72,r.y)+.3*smoothstep(.85,.95,r.y);vec2 g=vec2(vR.y*16.,(vR.x+vR.z)*14.);float rv=smoothstep(.17,.09,length(fract(g)-.5))*step(.5,vM.x+vM.z*4.);c=base*(.05+.24*L)+mix(base,vec3(1.,.8,.5),.35)*env*.55*(.4+.8*L)+wh*sp*1.2+hi*f*.55+wh*rv*.35+base*vM.z*1.3;al=.45;}
 else if(uFx<7.5){float st=floor(L*4.+.5)/4.;c=base*(.10+.66*st)+hi*step(nv,.33)*.7+base*vM.z*1.2;al=.55;}
 else if(uFx<8.5){vec3 q=vec3(sc*.0065,uT*.05);float ne=vn(q*vec3(1.,1.,1.)+vR*1.5)*.6+vn(q*2.7)*.4;vec2 cell=floor(sc/7.);float hs=h3(vec3(cell,4.)),s=step(.955,hs)*smoothstep(3.2,.4,length(fract(sc/7.)*7.-3.5))*(.5+.5*sin(uT*3.+hs*900.));c=mix(vec3(.02,.01,.07),mix(uA,uC,ne),smoothstep(.32,.8,ne)*.8)*(.55+.55*L)+vec3(1)*s*1.3+hi*pow(max(0.,1.-nv),2.)*1.35+base*vM.z*1.5;al=.6;}
 else if(uFx<9.5){float sm=vn(vec3(vW.x*4.,vW.y*3.-uT*.5,vW.z*4.+uT*.1));float w=smoothstep(.40,.46,L+.18*(sm-.5));c=base*w*.72+wh*step(nv,.24)*.75+base*vM.z*1.+base*sm*.05;al=.8;}
 else if(uFx<10.5){vec2 g=vec2(vR.y*8.,(vR.x+vR.z)*8.);vec2 id=floor(g),fr=fract(g);float h=h3(vec3(id,2.)),ln=max(step(.95,fr.x)*step(.35,h),step(.95,fr.y)*step(h,.7)),nd=step(length(fr-.97),.09);float tw=step(.45,L);c=base*(.08+.42*tw+.10*step(.75,L))+mix(uC,vec3(1),.3)*(ln*.42+nd*.9)*(.6+.6*sin(uT*4.+h*40.))+hi*step(nv,.30)*.95+base*vM.z*1.5;al=.35;}
 else if(uFx<11.5){vec3 g=mix(uC,uA,smoothstep(.1,1.35,vW.y+.08*sin(uT*2.)));float bar=step(.30,fract(vW.y*22.+uT*.5)),tr=step(.86,h3(vec3(floor(vW.y*19.),floor(uT*7.),1.)));c=g*(.06+.60*L)*mix(.35,1.,bar)+mix(g,vec3(1),.4)*f*1.4+vec3(1.,.1,.5)*tr*.30+vec3(.1,.9,1.)*tr*step(.5,fract(sc.y*.25))*.4+g*vM.z*1.5;}
 else if(uFx<12.5){float th=pow(max(0.,nv),1.4),b1=pow(max(dot(reflect(-v,n),normalize(vec3(-.35,.85,.45))),0.),90.),bb=0.;vec3 q=vR*15.;q.y-=uT*.35;vec3 ce=floor(q);float bh=h3(ce);bb=smoothstep(.30*bh,.30*bh-.07,length(fract(q)-.5))*step(.72,bh);c=mix(base*base*.55+base*.12,base*.72,th)*(.55+.55*L)+base*pow(max(0.,1.-nv),1.2)*.35+vec3(1)*(b1*1.4+step(.93,max(dot(reflect(-v,n),normalize(uKey)),0.))*.75)+wh*bb*.30+base*vM.z*.8;al=.55;}
 else if(uFx<13.5){vec3 q=vR*26.;vec3 ip=floor(q),fp=fract(q);float d1=9.,d2=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 o=vec3(x,y,0);vec2 p2=vec2(h3(ip+o),h3(ip+o+7.7));float d=length(o.xy+p2-fp.xy);if(d<d1){d2=d1;d1=d;}else d2=min(d2,d);}float cr=smoothstep(.05,.0,d2-d1);float ch=pow(L,1.8);c=mix(base,vec3(1.,.82,.5),.25)*(.035+.78*ch)*(.85+.3*vn(vR*40.))*(1.-.55*cr)+vec3(1.,.85,.5)*f*.75+wh*sp*.25+base*vM.z*1.1;al=.55;}
 else if(uFx<14.5){float d=1.-L,l1=smoothstep(.12,.0,abs(fract((sc.x+sc.y)*.13)-.5)-.40*(1.-d)),a1=abs(fract((sc.x+sc.y)*.15)-.5)*2.,a2=abs(fract((sc.x-sc.y)*.15)-.5)*2.;float in1=smoothstep(d-.1,d+.12,a1*.9+.12),in2=smoothstep(d*1.25-.45,d*1.25-.2,a2);c=base*(.04+.66*in1*in2*(.45+.6*L))+hi*step(nv,.27)*.7+base*vM.z*1.1;al=.5;}
 else if(uFx<15.5){float st=L<.33?.22:L<.62?.55:.92;c=base*st*.92+vec3(1)*step(.80,sp)*.6;float ol=step(nv,.34);c=mix(c,vec3(.01,.01,.03),ol);c+=hi*step(nv,.13)*1.0+base*vM.z*.6;al=.85;}
 else if(uFx<16.5){vec2 g=mat2(.866,.5,-.5,.866)*sc/8.5;float d=length(fract(g)-.5),r=.62*sqrt(clamp(1.05-L*1.15,0.,1.));float dt=smoothstep(r+.08,r-.08,d);c=mix(base*.85,base*base*.12,dt);c=mix(c,vec3(.0,.0,.01),step(nv,.32));c+=hi*step(nv,.13)*.9+base*vM.z*.5;al=.85;}
 else if(uFx<17.5){float a=vn(vR*vec3(6.,4.2,6.)+3.);vec3 b1=a>.62?uC:a<.38?mix(uA,uC.zxy,.45)*.75:uA;b1=mix(b1,uC,step(.5,vM.x));c=b1*(.12+.60*(L>.45?1.:.55))+wh*step(nv,.27)*.42+b1*vM.z*.7;al=.7;}
 else if(uFx<18.5){float y=vW.y,fl=vn(vec3(vW.x*6.,y*4.-uT*2.1,vW.z*6.))*.6+vn(vec3(vW.x*14.,y*9.-uT*3.6,vW.z*14.))*.4,he=smoothstep(.42,.78,fl+.30*(1.-ht)-.10);vec3 fi=mix(uA,mix(uC,vec3(1.,.8,.4),.4),smoothstep(.5,1.,he));c=base*(.03+.16*L)+fi*he*(.34+.30*nv)+hi*pow(max(0.,1.-nv),2.8)*1.1+wh*sp*.6+base*vM.z*1.6;al=.5;}
 else{float tk=floor(uT*7.);vec2 q=sc+4.*vec2(vn(vec3(sc*.05,tk)),vn(vec3(sc*.05,tk+9.)));float a1=abs(fract((q.x*.8+q.y)*.105)-.5)*2.,a2=abs(fract((q.x-q.y*.6)*.09)-.5)*2.,wx=.6+.6*vn(vec3(sc*.8,1.));float hs=smoothstep(.75-.65*L,.95-.6*L,a1)+.5*smoothstep(.9,1.,a2+.35*(1.-L)-.2);c=base*(.06+.62*clamp(hs,0.,1.)*wx)+wh*smoothstep(.40,.26,nv+.10*vn(vec3(sc*.12,tk)))*.75*wx+base*vM.z*1.;al=.5;}
 float sw=fract(uT*.28)*3.2-.5;c+=base*smoothstep(.07,0.,abs(vW.y-sw))*.25;
 c*=mix(.5,1.,smoothstep(0.,.5,vW.y));c*=.95+.05*sin(uT*37.)*sin(uT*11.3);
 c=mix(c,vec3(1.,.93,.9)*(.25+f*1.6+k*.5),uHurt*.5);c+=base*uCharge*f*1.2;
 c+=mix(base,vec3(1),.55)*edge;
 if(uMir>.5){c*=.30*exp(-vW.y*1.25);al=0.;}
 o=vec4(c*uGain,al*smoothstep(0.,.3,uRise));}`;
// light points: rise out of the card, cling to the body in "Particles" look, and scatter when the figure breaks
SH.ptV = `#version 300 es
precision highp float;${SH.noise}${SH.skin}
uniform vec3 uEye,uA,uC,uKey;uniform float uPx,uLook,uBlow,uSpin;out vec4 vC;
void main(){vec3 n;vec3 p=skin(n);float id=float(gl_VertexID),r1=h3(vec3(id*.013,2.,5.)),r2=h3(vec3(id*.017,9.,1.)),r3=h3(vec3(id*.011,4.,8.)),a=0.,sz=1.;
 vec3 base=mix(uA,uC,clamp(aM.x,0.,1.)),v=normalize(uEye-p);n=normalize(n);float f=pow(max(0.,1.-abs(dot(n,v))),1.6),k=max(dot(n,normalize(uKey)),0.);
 if(uLook>1.5){a=(.10+.55*k+.95*f+aM.z*1.3)*step(-.12,dot(n,v));p+=n*.006*sin(uT*3.+id);sz=1.3+.6*aM.z;}
 if(uRise<2.6){float d=p.y+vn(aP*14.)*.16-uRise;if(d>0.){float q=clamp(d/.8,0.,1.);a=(1.-q)*(1.-q)*.8*step(r1,.6)*step(.02,uRise);float an=q*4.+r2*6.28;p.xz+=vec2(cos(an),sin(an))*q*.28;p.y-=d*.75;sz=1.2;}}
 if(uDis>0.){float d=dieAt(p,aP);if(d<uDis){float t=(uDis-d)*uBlow,l=1.1+r1*1.5;vec3 dir=normalize(p-uHit.xyz+vec3(0,.12,0)+.5*(vec3(r1,r2,r3)-.5));float g=1.-exp(-2.2*t);
   p+=dir*g*(.25+.75*r2)*.95+vec3(uHit.w*g*.55*r3,0.,0.);float an=uSpin*t*(1.+r3);p.xz+=vec2(cos(an+r1*6.28),sin(an+r1*6.28))*.12*uSpin*g;p.y+=(uSpin>.0?.45:-.32)*t*t*(.4+r2)+.05*sin(t*5.+r1*9.);if(p.y<.01)p.y=.01+.02*r2;
   a=(1.-smoothstep(l*.45,l,t))*(.75+.5*sin(t*18.+r3*20.));a*=.62;sz=.85+r2*.75;base=mix(base,vec3(1),.3*exp(-t*4.));}}
 vC=vec4(base,1.)*a;gl_Position=uVP*vec4(p,1.);gl_PointSize=a<.004?0.:max(1.3,uPx*sz/gl_Position.w);if(a<.004)gl_Position=vec4(9,9,9,1);}`;
SH.ptF = `#version 300 es
precision mediump float;in vec4 vC;out vec4 o;uniform float uGain;void main(){float d=length(gl_PointCoord-.5)*2.;o=vC*uGain*smoothstep(1.,.15,d);}`;
SH.quadV = `#version 300 es
in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0,1);}`;
SH.bgF = `#version 300 es
precision highp float;${SH.noise}
in vec2 vU;out vec4 o;uniform mat4 uCam;uniform vec3 uEye,uC1,uC2;uniform vec2 uTan,uF1,uF2,uI;uniform vec4 uRing[4];uniform float uT;uniform int uTab;uniform vec3 uT1,uT2,uT3,uS1,uS2;
void main(){vec3 tbg=vec3(0);vec2 q=(vU*2.-1.)*uTan;vec3 d=normalize(mat3(uCam)*vec3(q,-1.));
 vec3 c=mix(uS1,uS2,smoothstep(-.1,.5,d.y))*1.7;c+=(uC1*smoothstep(.2,-.9,d.x)*uI.x+uC2*smoothstep(-.2,.9,d.x)*uI.y)*.03*smoothstep(.6,0.,abs(d.y));
 vec2 sk=vec2(atan(d.x,-d.z),d.y);
 if(d.y>-.02||uTab==8){if(uTab==8){vec2 q=sk*70.;float h=h3(vec3(floor(q),1.));c+=vec3(.8,.85,1.)*step(.93,h)*smoothstep(.3,.0,length(fract(q)-.5))*.8+uT3*pow(vn(vec3(sk*4.,2.)),3.)*.22;}
  else if(uTab==2||uTab==13||uTab==15){float a=atan(d.x,d.y+.25);float r=smoothstep(.0,.5,sin(a*(uTab==15?44.:26.)+(uTab==15?uT*.4:0.)));c+=uT3*r*(uTab==15?.05:.045)*smoothstep(.8,.1,d.y)*smoothstep(-.02,.25,d.y);}
  else if(uTab==11){float su=length(vec2(sk.x,(sk.y-.20))*vec2(1.,1.15));float cut=step(.0,sin(sk.y*150.)+1.2-(.36-sk.y)*7.5+1.);c+=mix(vec3(1.,.05,.45),vec3(1.,.55,.1),smoothstep(.02,.42,sk.y))*smoothstep(.27,.262,su)*cut*.30;}
  else if(uTab==16){vec2 q=mat2(.8,.6,-.6,.8)*sk*34.;c+=uT3*smoothstep(.36,.30,length(fract(q)-.5)+d.y*.5)*.07*smoothstep(-.02,.2,d.y);}
  else if(uTab==4){float m=length(sk-vec2(.0,.30));c+=vec3(.75,.12,.07)*smoothstep(.215,.21,m)*.42;}}
 if(d.y<0.){float t=-uEye.y/d.y;vec3 p=uEye+d*t;float r=length(p.xz*vec2(.82,1.)),an=atan(p.z,p.x);vec2 g=p.xz;
  float w=vn(vec3(p.xz*1.3,1.))*.6+vn(vec3(p.xz*4.,2.))*.28+vn(vec3(p.xz*60.,5.))*.12,pt=0.,lc=0.;float aa=fwidth(g.x)+fwidth(g.y);
  if(uTab==0)pt=.75-.22*r+.25*vn(vec3(g*90.,1.));
  else if(uTab==1){float q=vn(vec3(g*.9,1.))*.65+vn(vec3(g*2.6,2.))*.35;pt=smoothstep(.25,.75,q)*.8+.12*smoothstep(.03,.0,abs(q-.5));w=.5;}
  else if(uTab==2){float a=fract(an*30./6.28318);pt=step(.5,a)*.75;lc=smoothstep(.03,.0,abs(a-.5))*.35;}
  else if(uTab==3){vec2 q=fract(g*2.2+vec2(0.,step(.5,fract(floor(g.x*2.2)*.5))*.5))-.5;float e=length(q*vec2(1.,.7));pt=.35+.4*smoothstep(.36,.33,e);lc=smoothstep(.03,.01,abs(e-.36))*.22+smoothstep(.07,.05,e)*.3;}
  else if(uTab==4){vec2 q=g*2.6;q.x+=step(.5,fract(floor(q.y)*.5))*.5;float e=length(vec2(fract(q.x)-.5,fract(q.y)-1.))*1.6;pt=.3+.6*step(.5,fract(e*3.));lc=smoothstep(.10,.03,abs(fract(e*3.)-.5))*.18;}
  else if(uTab==5)pt=.5+.2*g.x;
  else if(uTab==6){pt=.45+.45*vn(vec3(g.x*1.2,g.y*14.,2.));float e=length(g),te=.62+.05*step(0.,sin(an*18.+uT*.5));lc=(smoothstep(.025,.0,abs(e-te))+smoothstep(.02,.0,abs(e-.36)))*.45+smoothstep(.02,.0,abs(e-.12))*.4;}
  else if(uTab==7){vec2 q=floor(g*4.);pt=mod(q.x+q.y,2.);}
  else if(uTab==8){vec2 q=g*13.;float h=h3(vec3(floor(q),3.));pt=smoothstep(.35,.8,w);lc=step(.90,h)*smoothstep(.22,.02,length(fract(q)-.5))*1.3;}
  else if(uTab==9)pt=step(.5,fract(g.x*1.1+g.y*.3))*.55+.25*w;
  else if(uTab==10||uTab==11){float gw=uTab==11?2.2:3.4;vec2 q=abs(fract(g*gw)-.5);float l=max(smoothstep(.44,.5,q.x),smoothstep(.44,.5,q.y));pt=.3+.3*w;lc=l*(uTab==11?.55:.26);}
  else if(uTab==12){pt=.6+.4*sin(g.x*1.6+g.y*2.1);lc=smoothstep(.32,.02,abs(g.x*.5+g.y+.35))*.10;}
  else if(uTab==13)pt=.3+.6*vn(vec3(g.x*1.,g.y*17.,1.))*smoothstep(3.,.4,r);
  else if(uTab==14){float e=length(g);pt=.7-.25*e;lc=(smoothstep(.014,.0,abs(e-1.0))+smoothstep(.012,.0,abs(e-1.12))+smoothstep(.012,.0,abs(e-.5)))*.6;for(int i=0;i<7;i++){float a=float(i)*.8976+uT*.05,b=a+2.6928;vec2 A=vec2(cos(a),sin(a)),B=vec2(cos(b),sin(b)),pa=g-A,ba=B-A;lc+=smoothstep(.012,.0,length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)))*.35;}}
  else if(uTab==15)pt=step(.5,fract(an*18./6.28318+uT*.02));
  else if(uTab==16){vec2 q=fract(g*4.)-.5;pt=smoothstep(.30,.27,length(q));}
  else if(uTab==17){pt=.15+.1*w;for(int i=0;i<5;i++){vec2 q=vec2(sin(float(i)*2.4)*1.9,cos(float(i)*2.4)*.9);float e=length(g-q);pt=mix(pt,1.,smoothstep(.36,.35,e));lc+=smoothstep(.012,.0,abs(e-.46))*.4;}}
  else if(uTab==18){float cr=smoothstep(.045,.0,abs(vn(vec3(g*2.4,4.))-.5));pt=smoothstep(.4,.8,w);tbg=vec3(1.,.12,.05)*cr*(.35+.25*sin(uT*1.7+g.x*3.));}
  else{pt=.45;float ly=abs(fract(g.y*3.2)-.5);lc=smoothstep(.46,.5,ly)*.40;tbg=vec3(.8,.12,.14)*smoothstep(.02,.0,abs(g.x+1.0))*.35;}
  vec3 tb=mix(uT2,uT1,clamp(pt,0.,1.))*(.62+.3*w)+uT3*lc*.6+tbg*.5;
  float d1=length(p.xz-uF1),d2=length(p.xz-uF2);tb+=uC1*uI.x*(.30*exp(-d1*d1*2.4)+.05/(1.+d1*d1*2.))*(.6+.7*w)+uC2*uI.y*(.30*exp(-d2*d2*2.4)+.05/(1.+d2*d2*2.))*(.6+.7*w);
  float ln=smoothstep(.012,.0,abs(r-2.62))*.5+smoothstep(.006,.0,abs(r-2.70))*.3;tb*=1.+.35*(uI.x*exp(-d1*d1*1.3)+uI.y*exp(-d2*d2*1.3));tb+=uT3*ln*.45;
  for(int i=0;i<4;i++){float a=uRing[i].z;if(a>0.&&a<1.){float x=length(p.xz-uRing[i].xy)-a*uRing[i].w;tb+=mix(uC1,uC2,.5)*exp(-x*x*260.)*(1.-a)*(1.-a)*1.1;}}
  float rim=smoothstep(3.02,2.98,r);c=mix(c*mix(1.,.6,smoothstep(0.,-.3,d.y)),tb*smoothstep(3.6,1.2,r),rim)+uT3*smoothstep(.035,0.,abs(r-3.0))*.4;}
 o=vec4(c,1);}`;
SH.fxV = `#version 300 es
in vec3 aP;in vec4 aC;in vec2 aU;uniform mat4 uVP;out vec4 vC;out vec2 vU;void main(){vC=aC;vU=aU;gl_Position=uVP*vec4(aP,1.);}`;
SH.fxF = `#version 300 es
precision mediump float;in vec4 vC;in vec2 vU;out vec4 o;void main(){float a=1.;if(vU.x>-1.5){float d=length(vU);a=max(0.,1.-d);a=a*a*(.35+1.4*a*a);}o=vec4(vC.rgb*vC.a*a,1.);}`;
SH.cardV = `#version 300 es
in vec2 aP;uniform mat4 uVP,uM;uniform float uFront;out vec2 vU;void main(){vU=vec2(uFront>.5?aP.x*.5+.5:.5-aP.x*.5,.5-aP.y*.5);gl_Position=uVP*uM*vec4(aP.x*.5,0.,-aP.y*.7,1.);}`;
SH.cardF = `#version 300 es
precision mediump float;in vec2 vU;uniform sampler2D uS;uniform vec3 uL;uniform float uG;out vec4 o;void main(){vec4 t=texture(uS,vU);vec3 c=t.rgb*t.rgb*(.17+uL*.22)+uL*uG*t.rgb*.4;o=vec4(c*t.a,t.a);}`;
SH.domeV = `#version 300 es
in vec2 aP;uniform mat4 uVP;uniform vec3 uCen;uniform float uR,uDir;out vec3 vD,vW;void main(){float th=(aP.x*.5+.5)*3.14159*.62,ph=aP.y*3.14159;vD=vec3(cos(th),sin(th)*cos(ph),sin(th)*sin(ph));vW=uCen+vec3(vD.x*uDir,vD.yz)*uR;gl_Position=uVP*vec4(vW,1.);}`;
SH.domeF = `#version 300 es
precision highp float;${SH.noise}
in vec3 vD,vW;out vec4 o;uniform vec3 uEye,uCol,uCen;uniform vec4 uImp[6];uniform float uPow,uBreak,uT,uDir;
void main(){if(vW.y<.01)discard;vec2 u=vD.zy/(1.+vD.x)*8.5;vec2 s=vec2(1.,1.7320508),h=s*.5,a=mod(u,s)-h,b=mod(u-h,s)-h;vec2 g=dot(a,a)<dot(b,b)?a:b,id=u-g;vec2 ag=abs(g);float e=max(dot(ag,normalize(s)),ag.x),ln=smoothstep(.43,.495,e);
 float r=h3(vec3(id,3.));if(uBreak>0.&&r*.8+length(id)*.05<uBreak)discard;
 vec3 v=normalize(uEye-vW),n=normalize(vW-uCen);float f=pow(max(0.,1.-abs(dot(n,v))),2.2),x=ln*.10+f*.30+.018,cr=0.;
 for(int i=0;i<6;i++){float t=uImp[i].w;if(t>=0.){float d=distance(vD,normalize(uImp[i].xyz));x+=exp(-pow(abs(d-t*1.5)*7.,2.))*(.4+ln*1.4)*exp(-t*2.6)*1.5+exp(-d*d*14.)*exp(-t*3.5)*1.3+exp(-d*d*9.)*ln*.35;}}
 float rim=smoothstep(.55,.62,1.-vD.x*.5-.12);x+=smoothstep(.10,.0,abs(vD.x+.33))*.0;x*=.85+.15*sin(vW.y*90.-uT*6.);o=vec4(uCol*x*uPow,1.);}`;
// a single broken pixel would be smeared into a big blot by the glow, so both passes drop those
SH.downF = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uS;uniform vec2 uP;uniform float uFirst;out vec4 o;vec3 t(vec2 d){vec3 c=texture(uS,vU+d*uP).rgb;if(!(c.r+c.g+c.b<4e3))c=vec3(0);return uFirst>.5?c*smoothstep(.12,.9,max(c.r,max(c.g,c.b))):c;}void main(){o=vec4((t(vec2(-1,-1))+t(vec2(1,-1))+t(vec2(-1,1))+t(vec2(1,1)))*.25,1);}`;
SH.upF = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uS;uniform vec2 uP;out vec4 o;void main(){vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uS,vU+vec2(x,y)*uP).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.,1);}`;
SH.outF = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uS,uG;uniform float uT,uAb,uPix,uAsp,uBl;out vec4 o;void main(){vec2 u=vU;if(uPix>.5){vec2 g=vec2(floor(150.*uAsp),150.);u=(floor(vU*g)+.5)/g;}vec2 d=(u-.5)*uAb*(1.-uPix);vec3 c=vec3(texture(uS,u+d).r,texture(uS,u).g,texture(uS,u-d).b);if(!(c.r+c.g+c.b<4e3))c=vec3(0);c+=texture(uG,u).rgb*uBl;c=1.-exp(-c*1.35);c=pow(c,vec3(.86));float v=length((vU-.5)*vec2(1.05,.9));c*=1.-v*v*.75;if(uPix>.5){float bay=mod(floor(u.x*150.*uAsp)+floor(u.y*150.),2.)*.5-.25;c=floor(c*9.+.5+bay*.6)/9.;}c+=(fract(sin(dot(vU*vec2(1271.,911.)+fract(uT)*7.,vec2(12.9898,78.233)))*43758.5)-.5)*.014;o=vec4(c,1);}`;

class Stage {
  constructor(cv) {
    this.cv = cv; const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
    this.half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.fig = this.prog(SH.figV, SH.figF); this.pt = this.prog(SH.ptV, SH.ptF); this.bg = this.prog(SH.quadV, SH.bgF); this.fx = this.prog(SH.fxV, SH.fxF); this.card = this.prog(SH.cardV, SH.cardF); this.dome = this.prog(SH.domeV, SH.domeF); this.down = this.prog(SH.quadV, SH.downF); this.up = this.prog(SH.quadV, SH.upF); this.out = this.prog(SH.quadV, SH.outF);
    this.quad = this.vao2([-1, -1, 1, -1, -1, 1, 1, 1]); const g = []; for (let i = 0; i < 40; i++) for (let j = 0; j < 56; j++) { const q = (a, b) => g.push(a / 40 * 2 - 1, b / 56 * 2 - 1); q(i, j); q(i + 1, j); q(i, j + 1); q(i + 1, j); q(i + 1, j + 1); q(i, j + 1); } this.domeV = this.vao2(g); this.domeN = g.length / 2;
    this.fxVao = gl.createVertexArray(); this.fxBuf = gl.createBuffer(); gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);[[0, 3, 0], [1, 4, 12], [2, 2, 28]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o); }); gl.bindVertexArray(null);
    this.scale = 1; this.models = {};
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + s.slice(0, 200)); gl.attachShader(p, h); }
    ['aP', 'aN', 'aM0', 'aI', 'aW'].forEach((n, i) => vs.includes('aC;') ? 0 : gl.bindAttribLocation(p, i, n)); if (vs.includes('aC;')) ['aP', 'aC', 'aU'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''), l = gl.getUniformLocation(p, a.name); u[k] = { l, t: a.type }; }
    return { p, set: (o) => { for (const k in o) { const q = u[k]; if (!q) continue; const v = o[k]; switch (q.t) { case gl.INT: case gl.SAMPLER_2D: gl.uniform1i(q.l, v); break; case gl.FLOAT: gl.uniform1f(q.l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(q.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(q.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(q.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(q.l, false, v); break; default: gl.uniform1i(q.l, v); } } } };
  }
  vao2(a) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return v; }
  has(name) { return !!this.models[name]; }
  model(name) { const m = this.models[name]; if (!m) throw new Error('hologram not sculpted: ' + name); return m; }
  // hand a finished sculpture (see sculpt.js) to the graphics card
  put(name, d) {
    const gl = this.gl, F = [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.SHORT, true, 12], [2, 4, gl.UNSIGNED_SHORT, true, 20], [3, 4, gl.UNSIGNED_BYTE, false, 28], [4, 4, gl.UNSIGNED_BYTE, true, 32]];
    const mk = (v, idx) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); for (const [l, n, t, norm, o] of F) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, 36, o); } if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); } gl.bindVertexArray(null); return a; };
    this.models[name] = { ...d.meta, vao: mk(d.v, d.i), n: d.i.length, pv: mk(d.p), pn: d.p.byteLength / 36 };
  }
  tex(cv) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }
  size() {
    const gl = this.gl, dpr = Math.min(devicePixelRatio || 1, 1.75) * this.scale, w = this.force ? this.force[0] : Math.max(2, Math.round(this.cv.clientWidth * dpr)), h = this.force ? this.force[1] : Math.max(2, Math.round(this.cv.clientHeight * dpr)); if (this.w === w && this.h === h) return; this.w = this.cv.width = w; this.h = this.cv.height = h;
    (this.kill || []).forEach(f => f()); this.kill = []; const fmt = this.half ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    const T = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt[0], w, h, 0, fmt[1], fmt[2], null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.kill.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w, h }; };
    this.sc = T(w, h); this.bl = []; for (let i = 1; i <= 5; i++) this.bl.push(T(Math.max(2, w >> i), Math.max(2, h >> i)));
    for (const s of [Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), 0]) { const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt[0], w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); this.ms = f; const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; this.kill.push(() => { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); }); if (ok) break; }
  }
  // S: everything about one instant
  draw(S) {
    const gl = this.gl; this.size(); const { w, h } = this, asp = w / h, fov = S.fov(asp), view = M.look(S.eye, S.at), VP = M.mul(M.persp(fov, asp, .1, 40), view), cam = M.rigidInv(view), tn = Math.tan(fov / 2); this.VP = VP;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const F = S.figs; gl.useProgram(this.bg.p); this.bg.set({ uCam: cam, uEye: S.eye, uTan: [tn * asp, tn], uC1: F[0].A, uC2: F[1].A, uF1: F[0].foot, uF2: F[1].foot, uI: [F[0].light, F[1].light], uRing: S.rings, uT: S.t, ...S.theme }); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.card.p); for (const c of S.cards) { const fr = c.m[5] > 0 ? 1 : 0; gl.bindTexture(gl.TEXTURE_2D, fr ? c.front : c.back); this.card.set({ uVP: VP, uM: c.m, uFront: fr, uS: 0, uL: c.l, uG: c.g }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    const look = S.look, common = { uVP: VP, uT: S.t, uEye: S.eye, uKey: S.key, uLook: look, ...S.theme, uSc: 900 / h };
    const items = F.filter(f => f.rise > .01 && f.dis < 4).concat(S.dice);
    const surf = (mir) => { gl.useProgram(this.fig.p); this.fig.set({ ...common, uMir: mir }); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); const one = (f, pre) => { this.fig.set({ uB: f.B, uSide: f.side, uGlitch: f.glitch || 0, uHit: f.hit || [0, 0, 0, 0], uRise: f.rise, uDis: f.dis, uA: f.A, uC: f.C, uGain: f.gain ?? 1, uHurt: f.hurt || 0, uCharge: f.charge || 0, uPre: pre }); gl.bindVertexArray(f.m.vao); gl.drawElements(gl.TRIANGLES, f.m.n, gl.UNSIGNED_INT, 0); };
      gl.disable(gl.BLEND); gl.colorMask(false, false, false, false); gl.depthMask(true); items.forEach(f => one(f, 1)); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); if (look < 1.5) items.forEach(f => one(f, 0)); else items.filter(f => f.die).forEach(f => one(f, 0)); gl.depthMask(true); };
    if (look < 1.5) { surf(1); gl.clear(gl.DEPTH_BUFFER_BIT); } surf(0); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.pt.p); this.pt.set({ ...common, uMir: 0, uPx: h * .0125 / tn * .5, uGain: look > 1.5 ? .8 : 1 }); for (const f of items) { if (f.die || (look < 1.5 && f.rise >= 2.6 && f.dis <= 0)) continue; this.pt.set({ uB: f.B, uSide: f.side, uGlitch: f.glitch || 0, uHit: f.hit || [0, 0, 0, 0], uRise: f.rise, uDis: f.dis, uA: f.A, uC: f.C, uBlow: f.blow || 1.4, uSpin: f.spin || 0 }); gl.bindVertexArray(f.m.pv); gl.drawArrays(gl.POINTS, 0, f.m.pn); }
    if (S.dome && S.dome.p > .003) { const d = S.dome; gl.useProgram(this.dome.p); this.dome.set({ uVP: VP, uEye: S.eye, uCen: d.c, uR: d.r, uDir: d.dir, uCol: d.col, uImp: d.imp, uPow: d.p, uBreak: d.br, uT: S.t }); gl.bindVertexArray(this.domeV); gl.drawArrays(gl.TRIANGLES, 0, this.domeN); }
    const fx = new Fx(S.eye, cam); S.fx(fx); if (fx.v.length) { gl.useProgram(this.fx.p); this.fx.set({ uVP: VP }); gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fx.v), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, fx.v.length / 9); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sc.f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const pass = (p, s, d, o) => { gl.bindFramebuffer(gl.FRAMEBUFFER, d ? d.f : null); gl.viewport(0, 0, d ? d.w : w, d ? d.h : h); gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.t); p.set({ uS: 0, uP: [1 / s.w, 1 / s.h], ...o }); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    let s = this.sc; this.bl.forEach((d, i) => { pass(this.down, s, d, { uFirst: i ? 0 : 1 }); s = d; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length - 1; i > 0; i--) pass(this.up, this.bl[i], this.bl[i - 1], {}); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bl[0].t); pass(this.out, this.sc, null, { uG: 1, uT: S.t, uAb: .0025 + S.shake * .012 + (S.theme.uFx === 11 ? .004 : 0), uPix: S.theme.uPix, uBl: S.theme.uBl, uAsp: asp });
  }
  // world point → css pixels
  project(p) { const m = this.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(M.pt(m, p)[0] / w * .5 + .5) * this.cv.clientWidth, (.5 - M.pt(m, p)[1] / w * .5) * this.cv.clientHeight]; }
}
class Fx { // additive ribbons, streaks and glows
  constructor(eye, cam) { this.v = []; this.eye = eye; this.r = [cam[0], cam[1], cam[2]]; this.u = [cam[4], cam[5], cam[6]]; }
  p(q, c, a, u = -2, w = 0) { this.v.push(q[0], q[1], q[2], c[0], c[1], c[2], a, u, w); }
  // circle of light round direction n; gap leaves dashes, turn spins it
  ring(p, n, R, w, c, a, o = {}) { if (a <= .003) return; n = V.norm(n); const X = V.norm(V.cross(n, Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), Y = V.cross(n, X), N = o.n || 56, P = i => { const g = i / N * 6.28318 + (o.turn || 0); return V.mad(V.mad(p, X, Math.cos(g) * R), Y, Math.sin(g) * R); }; for (let i = 0; i < N; i++) if (!o.gap || i % o.gap < o.gap * .7) this.line(P(i), P(i + 1), w, c, a, a);
    if (o.arrows) for (let k = 0; k < o.arrows; k++) { const g = k / o.arrows * 6.28318 + (o.turn || 0), e = [Math.cos(g), Math.sin(g)], T = V.add(V.mul(X, -e[1] * o.dir), V.mul(Y, e[0] * o.dir)), O = V.add(V.mul(X, e[0]), V.mul(Y, e[1])), q = V.mad(V.mad(p, O, R), T, R * .13); for (const s of [1, -1]) this.line(q, V.mad(V.mad(q, T, -R * .24), O, s * R * .16), w * 1.5, c, a * 1.3, a * .9); } }
  // travelling bolt with a sparkling tail
  bolt(q, path, c, c2, s = .2) { if (q < 0 || q > 1.12) return; for (let n = 0; n < 14; n++) { const u = q - n * .025; if (u > 0 && u <= 1) this.glow(path(u), s * (1 - n / 15), n < 2 ? [1, .93, .88] : c, (1 - n / 14) * .8); } for (let n = 0; n < 34; n++) { const r = rng(n + 90), u = q - r() * .4; if (u > 0 && u <= 1) this.glow(V.add(path(u), [(r() - .5) * .16, (r() - .5) * .16, (r() - .5) * .16]), .018, c2, .85); } }
  // column of light standing on the table
  beam(p, R, H, c, a, t) { if (a <= .003) return; for (let i = 0; i < 30; i++) { const g = i / 30 * 6.28318 + t * .5, e = R * (.55 + .45 * Math.abs(Math.sin(i * 5.1))), q = [p[0] + Math.cos(g) * e, .02, p[2] + Math.sin(g) * e]; this.line(q, [q[0], H, q[2]], .03, c, a * .34, 0); } this.glow([p[0], .08, p[2]], R * 2.4, c, a * .7); }
  glow(p, s, c, a) { if (a <= .003) return; const k = (x, y) => this.p(V.mad(V.mad(p, this.r, x * s), this.u, y * s), c, a, x, y); k(-1, -1); k(1, -1); k(-1, 1); k(1, -1); k(1, 1); k(-1, 1); }
  line(a, b, w, c, a0, a1) { const n = V.mul(V.norm(V.cross(V.sub(b, a), V.sub(this.eye, a))), w), A = V.add(a, n), B = V.sub(a, n), C = V.add(b, n), D = V.sub(b, n); this.p(A, c, a0); this.p(B, c, a0); this.p(C, c, a1); this.p(B, c, a0); this.p(D, c, a1); this.p(C, c, a1); }
  ribbon(L, c) { for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (a.a + b.a < .004) continue; this.p(a.t, c, a.a); this.p(a.b, c, a.a * .05); this.p(b.t, c, b.a); this.p(a.b, c, a.a * .05); this.p(b.b, c, b.a * .05); this.p(b.t, c, b.a); } }
  burst(o, t, seed, n, c, pow, life = .9) { if (t < 0 || t > life) return; const r = rng(seed); for (let i = 0; i < n; i++) { const a = r() * 6.283, z = r() * 2 - 1, q = Math.sqrt(1 - z * z), s = pow * (.25 + r() * r() * 1.6), d = [Math.cos(a) * q * s, z * s + pow * .25, Math.sin(a) * q * s], l = life * (.35 + .65 * r()); if (t > l) { continue; } const at = t => { const e = (1 - Math.exp(-3.2 * t)) / 3.2, p = V.mad(o, d, e); p[1] -= 2.4 * t * t; if (p[1] < .01) p[1] = .02 - p[1] * .3; return p; }; this.line(at(Math.max(0, t - .035)), at(t), .0045, c, 0, (1 - t / l) * 1.5); } const f = Math.exp(-t * 11); this.glow(o, .34 * pow * .35 + .2, c, f * .9); }
}
export { Stage };
