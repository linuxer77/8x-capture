import { hasChip } from "./glass";

/* A white beam, and the seven colours it splits into, as light in hazy air. One WebGL2 triangle over the whole stage. */

const LIGHT = `#version 300 es
precision highp float;
out vec4 result;
uniform vec2 uSize, uFrom, uIn, uOut, uFoot;  // in CSS pixels, from the top left
uniform vec2 uTop, uBottom;       // where the first and the last colour leave the glass
uniform vec2 uEnds;               // how high they are at the edge of the screen
uniform float uScale, uTime, uUnit;
uniform float uBeam, uInside, uReach, uOpen, uFlash;
uniform float uGlow[7], uCut[8];    // how bright each colour is, and where it starts and ends
uniform vec3 uHand;               // the pointer, and how much of it there is
const float PI = 3.14159265;
// The light of the glass X at the top of the page, in seven: coral, pink, magenta, purple, violet, indigo, blue.
const vec3 TINT[7] = vec3[](vec3(1.3,.19,.22),vec3(1.32,.15,.56),vec3(1.16,.15,1.08),vec3(.72,.14,1.5),vec3(.40,.22,1.65),vec3(.17,.34,1.5),vec3(.04,.60,1.3));

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float smoke(vec2 p){ return .55*noise(p)+.30*noise(p*2.1+7.3)+.15*noise(p*4.3+1.7); }
float spot(vec2 p, vec2 at, vec2 size){ vec2 q = (p-at)/size; return exp(-dot(q,q)); }

vec3 tint(float t){ return TINT[int(clamp(t,0.,6.999))]; }

void main(){
  vec2 p = vec2(gl_FragCoord.x,uSize.y*uScale-gl_FragCoord.y)/uScale;
  vec3 glow = vec3(0.), line = vec3(0.); float body = uUnit*.021;

  // The beam, from the edge of the screen to the glass.
  vec2 way = uIn-uFrom; float far = length(way); way /= far;
  float along = dot(p-uFrom,way)/far, off = dot(p-uFrom,vec2(-way.y,way.x));
  float gate = p.x-uIn.x-(uIn.y-p.y)*.645; // the left side of the glass
  float shown = smoothstep(uBeam+.001,uBeam-.05,along-.06*step(1.,uBeam))*smoothstep(.7,-.7,gate)*step(.001,uBeam);
  float d = abs(off), pass = exp(-pow((along-fract(uTime*.2)*1.4)*7.,2.));
  if(shown>0. && d<uUnit*.5){
    float fine = d>body*2.5 ? 0. : .55*noise(vec2(off*.55,along*3.+uTime*.1))+.45*noise(vec2(off*1.3+9.,along*5.));
    glow += shown*(.5+.9*fine)*mix(.55,.95,along)*exp(-pow(d/body,2.)*1.1);
    glow += shown*mix(.15,.30,along)*pow(1.+pow(d/(uUnit*.045),2.),-1.6);
    line += shown*exp(-pow(d/mix(1.5,2.1,along),2.))*(.85+.4*pass);
  }
  float tip = step(.001,uBeam)*(1.-smoothstep(.97,1.,uBeam));
  vec2 head = uFrom+way*far*uBeam;
  glow += tip*(1.3*spot(p,head,vec2(uUnit*.022))+.45*spot(p,head,vec2(uUnit*.055))+.35*spot(p,head,vec2(uUnit*.30,uUnit*.007)));

  // Inside the glass it starts to come apart.
  float w = (p.x-uIn.x)/(mix(uTop.x,uBottom.x,.5)-uIn.x);
  if(gate>-1. && w<1.15){
    w = max(w,0.);
    float top = mix(uIn.y-body,uTop.y,w), bottom = mix(uIn.y+body,uBottom.y,w), t = (p.y-top)/(bottom-top);
    float edge = mix(uTop.x,uBottom.x,t), soft = (bottom-top)*.5;
    float in_ = smoothstep(-.7,.7,gate)*smoothstep(-.9,.9,(p.y-top))*smoothstep(-.9,.9,(bottom-p.y))*smoothstep(edge+.7,edge-.7,p.x)*smoothstep(uInside,uInside-.1,w);
    // Dense along its middle, and hazy towards the faces, like light in real glass.
    float lay = abs(t-.5)*2., grain = .45+.9*noise(vec2(t*13.,w*2.+uTime*.07));
    vec3 tone = mix(vec3(.75),tint(t*7.)*1.15,smoothstep(.25,1.,w)*uOpen);
    glow += in_*tone*grain*(.20+.50*exp(-lay*lay*3.))*mix(1.,.75,w);
    line += in_*.55*exp(-pow((p.y-mix(top,bottom,.5))/1.3,2.))*(1.-.7*w*uOpen);
    glow += .13*smoothstep(uInside,uInside-.1,w)*step(w,1.)*pow(1.+pow(max(abs(p.y-mix(top,bottom,.5))-soft,0.)/(uUnit*.03),2.),-1.7);
  }

  // The seven bands. They open like a fan.
  float t = .5, u = 0., high = 1., edge = uSize.x;
  for(int k=0;k<4;k++){
    float start = mix(uTop.x,uBottom.x,clamp(t,0.,1.)); u = (p.x-start)/(edge-start); float q = clamp(u,0.,1.);
    float slit = (uBottom.y-uTop.y)*.5, aim = mix(uEnds.x,uEnds.y,.5);
    float top = mix(uTop.y,mix(aim-slit,uEnds.x,uOpen),q), bottom = mix(uBottom.y,mix(aim+slit,uEnds.y,uOpen),q);
    high = bottom-top; t = (p.y-top)/high;
  }
  if(u>0. && u<1. && t>-1. && t<2.){
    float front = smoothstep(uReach,uReach-.16,u);
    // Fine shafts that run out from the slit, and light that thins with distance.
    float shafts = .42*noise(vec2(t*31.,u*1.4-uTime*.05))+.33*noise(vec2(t*83.+5.,u*2.2+uTime*.04))+.25*noise(vec2(t*190.,u*3.));
    float thin = 1.9*exp(-u*3.4)+.74-.26*u;
    float run = exp(-pow((u-fract(uTime*.22)*1.5+.2)*4.,2.)), core = smoothstep(.52,.05,u);
    float hand = uHand.z<.01 ? 0. : uHand.z*.9*spot(p,uHand.xy,vec2(uUnit*.24));
    vec3 c = vec3(0.);
    // Only the band here and its two neighbours reach this far.
    int here = 0; for(int k=1;k<7;k++) if(t>=uCut[k]) here = k;
    for(int i=max(here-1,0);i<=min(here+1,6);i++){
      float half_ = (uCut[i+1]-uCut[i])*high*.5, d = (t-(uCut[i]+uCut[i+1])*.5)*high, k = abs(d)/max(half_,1.);
      float hot = smoothstep(.6,1.,uGlow[i]);
      // Soft sides, so that neighbours mix where they meet.
      float veil = exp(-pow(k,2.5)*1.15)+.05*exp(-k*1.2)*smoothstep(3.,2.,k), thread = exp(-pow(d/1.25,2.))*core*(.35+.35*hot);
      c += TINT[i]*uGlow[i]*(veil*(.48+1.05*shafts)*(1.+.35*run*hot)+thread*1.3)*(1.+hot*hand);
    }
    c *= thin*.95;
    float white = max(exp(-u*30.),1.-smoothstep(0.,.55,uOpen));
    float sum = exp(-pow(abs(t-.5)*2.,3.)*1.2)*(.7+.6*shafts);
    glow += mix(c,vec3(1.25)*sum,white)*front;
  }
  // The slit itself shines along the glass.
  vec2 slit_ = normalize(uBottom-uTop); vec2 at_ = p-uOut; float long_ = dot(at_,slit_), short_ = dot(at_,vec2(-slit_.y,slit_.x));
  glow += smoothstep(.9,1.,uInside)*.55*exp(-pow(long_/(uUnit*.075),4.))*exp(-pow(short_/(uUnit*.012),2.));

  // Colour lying on the table, beside the foot of the glass.
  vec2 floor_ = (p-uFoot)/uUnit;
  if(uOpen>0. && floor_.x>-.5 && floor_.x<1. && floor_.y>-.25 && floor_.y<.6) for(int i=0;i<7;i++){
    vec2 q = p-uFoot-vec2(float(i)*uUnit*.045,float(i)*uUnit*.017); float a = .10+.04*float(i);
    q = vec2(cos(a)*q.x+sin(a)*q.y,-sin(a)*q.x+cos(a)*q.y)/vec2(uUnit*.36,uUnit*.026);
    glow += TINT[i]*exp(-dot(q,q))*.17*uGlow[i]*uOpen;
  }

  // Where it goes in and comes out, and the flash when it first hits.
  float in_ = smoothstep(.96,1.,uBeam), out_ = smoothstep(.9,1.,uInside), breath = 1.+.06*sin(uTime*1.7);
  for(int k=0;k<2;k++){
    vec2 at = k==0?uIn:uOut; float on = (k==0?in_*.55:out_*.5)*breath, big = 1.+uFlash*(k==0?2.2:.7);
    glow += on*(1.3*spot(p,at,vec2(uUnit*.016*big))+.42*spot(p,at,vec2(uUnit*.055*big))+.12*spot(p,at,vec2(uUnit*.17*big)));
    line += on*(.55*spot(p,at,vec2(uUnit*.24*big,1.1))+.4*spot(p,at,vec2(1.1,uUnit*.085*big)));
  }
  float ring = length((p-uIn)/vec2(1.,.94))/uUnit;
  glow += uFlash*uFlash*.34*exp(-pow((ring-(1.-uFlash)*.85)/.03,2.));

  // Dust is only seen where there's light to catch.
  float dust = 0., air = 1.;
  if(max(glow.r,max(glow.g,glow.b))>.012){
    air = .58+.84*smoke(p/uUnit*3.2+vec2(-uTime*.05,uTime*.022));
    for(int k=0;k<2;k++){
      float cell = k==0?19.:37.; vec2 q = p/cell+vec2(-uTime*(k==0?.16:.10),sin(uTime*.2+float(k))*.12+uTime*.05), id = floor(q);
      float h = hash(id+float(k)*71.); vec2 at = .2+.6*vec2(hash(id+3.1),hash(id+8.7));
      float size = (k==0?.55:.9)+.5*h, d = length(q-id-at)*cell;
      dust += step(k==0?.80:.70,h)*smoothstep(size+.7,size-.3,d)*(.35+.65*sin(uTime*(.6+h*1.9)+h*90.))*(.35+1.3*fract(h*57.));
    }
  }
  vec3 c = glow*air+max(dust,0.)*glow*2.6;
  c = 1.-(1.-clamp(line,0.,1.))*exp(-c*1.35);
  c += (hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)/255.*step(.002,max(c.r,max(c.g,c.b)));
  c = clamp(c,0.,1.);
  result = vec4(c,max(c.r,max(c.g,c.b)));
}`;

const TRIANGLE = "#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.); }";

type Point = readonly [number, number];

/** Places are in CSS pixels from the top left. Amounts go from 0 to 1. */
export type LightScene = {
  from: Point;
  in: Point;
  out: Point;
  /** Where the first and the last colour leave the glass. */
  top: Point;
  bottom: Point;
  /** How high those two are at the edge of the screen. */
  ends: Point;
  /** The right side of the prism's foot. */
  foot: Point;
  /** How tall the prism's picture is. */
  unit: number;
  beam: number;
  inside: number;
  reach: number;
  open: number;
  flash: number;
  /** How bright each colour is. */
  glow: number[];
  /** Where each colour starts, from 0 to 1, and where the last one ends. */
  cuts: number[];
  /** The pointer, and how much its light shows. */
  hand: readonly [number, number, number];
};

export class Light {
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
  ) {}

  /** Nothing where there's no graphics chip. */
  static create(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl || !hasChip(gl)) return;
    const program = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, TRIANGLE], [gl.FRAGMENT_SHADER, LIGHT]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    return new Light(canvas, gl, program);
  }

  draw(scene: LightScene, size: Point, scale: number, seconds: number) {
    const { gl, canvas, program, places } = this;
    const [width, height] = size.map((side) => Math.round(side * scale));
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    const at = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    };
    gl.viewport(0, 0, width, height);
    const points = {
      ...{ uSize: size, uFrom: scene.from, uIn: scene.in, uOut: scene.out, uFoot: scene.foot },
      ...{ uTop: scene.top, uBottom: scene.bottom, uEnds: scene.ends },
    };
    for (const [name, [x, y]] of Object.entries(points)) gl.uniform2f(at(name), x, y);
    const numbers = {
      ...{ uScale: scale, uTime: seconds, uUnit: scene.unit },
      ...{ uBeam: scene.beam, uInside: scene.inside, uReach: scene.reach },
      ...{ uOpen: scene.open, uFlash: scene.flash },
    };
    for (const [name, value] of Object.entries(numbers)) gl.uniform1f(at(name), value);
    gl.uniform1fv(at("uGlow"), scene.glow);
    gl.uniform1fv(at("uCut"), scene.cuts);
    gl.uniform3fv(at("uHand"), scene.hand);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
