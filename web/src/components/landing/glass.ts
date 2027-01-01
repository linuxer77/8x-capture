/* Cut glass, ray traced in WebGL2: two play triangles, or a pyramid.
   Every wavelength bends by its own amount, so the colour in the edges is
   real dispersion of the lamps around it. */

const TRACE = `#version 300 es
precision highp float;
out vec4 result;
uniform vec2 uSize, uJitter;
uniform vec3 uEye, uLook;
uniform float uZoom, uAperture, uFocus, uSeed;
uniform float uGap, uTurn, uLamp, uPower, uStar;
uniform vec4 uScreen;             // centre y, half width, half height, brightness
uniform sampler2D uPicture;
uniform int uWaves;
const float FLOOR = -.552, SLOPE = .54, DEPTH = .17;
const int PLANES = 13;
vec4 plane[PLANES];

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 bevel(vec4 a, float side){ vec3 n = normalize(a.xyz*.62+vec3(0.,0.,side)*.78); float k = 1./length(a.xyz*.62+vec3(0.,0.,side)*.78); return vec4(n, (a.w*.62+DEPTH*.78)*k-.052); }
#ifdef PRISM
const float FOOT = -.54, TOP = .72, HALF = .60;
const int STONES = 1;
const vec4 AROUND = vec4(0.,-.05,0.,.98);
void cut(){
  vec3 side[4] = vec3[](vec3(1.,0.,0.),vec3(0.,0.,1.),vec3(-1.,0.,0.),vec3(0.,0.,-1.)), tip = vec3(0.,TOP,0.);
  for(int i=0;i<4;i++) side[i] = normalize(side[i]*(TOP-FOOT)+vec3(0.,HALF,0.));
  for(int i=0;i<4;i++){
    vec3 rib = normalize(side[i]+side[(i+1)%4]), rim = normalize(side[i]+vec3(0.,-1.,0.));
    plane[i] = vec4(side[i],dot(side[i],tip)); plane[4+i] = vec4(rib,dot(rib,tip)-.017);
    vec3 foot = normalize(vec3(side[i].x,0.,side[i].z))*HALF+vec3(0.,FOOT,0.); plane[8+i] = vec4(rim,dot(rim,foot)-.022);
  }
  plane[12] = vec4(0.,-1.,0.,-FOOT);
}
#else
const int STONES = 2;
const vec4 AROUND = vec4(-.62,0.,0.,.50);
void cut(){
  vec4 l = vec4(-1.,0.,0.,1.), u = vec4(normalize(vec3(SLOPE,1.,0.)),0.), d = vec4(normalize(vec3(SLOPE,-1.,0.)),0.);
  plane[0]=l; plane[1]=u; plane[2]=d; plane[3]=vec4(0.,0.,1.,DEPTH); plane[4]=vec4(0.,0.,-1.,DEPTH);
  plane[5]=bevel(l,1.); plane[6]=bevel(u,1.); plane[7]=bevel(d,1.);
  plane[8]=bevel(l,-1.); plane[9]=bevel(u,-1.); plane[10]=bevel(d,-1.);
  vec3 a = normalize(vec3(-1.,1.5,0.)), b = vec3(a.x,-a.y,0.);
  plane[11]=vec4(a,dot(a,vec3(-1.,SLOPE,0.))-.045); plane[12]=vec4(b,dot(b,vec3(-1.,-SLOPE,0.))-.045);
}
#endif
// Where a ray enters the cut stone, and through which face.
bool enter(vec3 o, vec3 d, out float t, out vec3 n){
  float a = -1e9, b = 1e9; n = vec3(0.);
  for(int i=0;i<PLANES;i++){ float c = dot(plane[i].xyz,d), e = plane[i].w-dot(plane[i].xyz,o);
    if(abs(c)<1e-6){ if(e<0.) return false; continue; }
    float s = e/c; if(c<0.){ if(s>a){a=s;n=plane[i].xyz;} } else b=min(b,s); }
  t = a; return a<b && a>1e-4;
}
float leave(vec3 o, vec3 d, out vec3 n){
  float b = 1e9; n = vec3(0.,0.,1.);
  for(int i=0;i<PLANES;i++){ float c = dot(plane[i].xyz,d); if(c>1e-6){ float s = (plane[i].w-dot(plane[i].xyz,o))/c; if(s<b){b=s;n=plane[i].xyz;} } }
  return max(b,0.);
}
float bar(float x, float at, float w, float soft){ return smoothstep(w+soft,w,abs(x-at)); }
// A black studio with a few lamps, violet on one side and blue on the other. They are never seen directly.
const vec3 WHITE = vec3(1.), VIOLET = vec3(1.05,.42,1.75), BLUE = vec3(.22,.85,1.75), AMBER = vec3(1.7,.85,.18);
vec3 studio(vec3 o, vec3 d){
  const float R = 5.;
  vec3 k = (sign(d)*R-o)/(d+vec3(1e-7)); float t = min(k.x,min(k.y,k.z)); vec3 p = o+d*t, v = vec3(0.); float s = uLamp;
  vec3 side = mix(VIOLET,BLUE,smoothstep(-2.6,2.6,p.x));
  if(t==k.z){
    if(d.z<0.){ float ring = max(abs(p.x)*.8,abs(p.y)); v += .40*smoothstep(1.5,4.4,ring)*side; v += 2.6*bar(p.x,-3.1+s*1.3,.16,.12)*bar(p.y,.6,2.8,.9)*VIOLET; v += 2.6*bar(p.x,3.2+s*1.1,.16,.12)*bar(p.y,.6,2.8,.9)*BLUE;
      v += 1.7*bar(p.y,2.5+.4*s,.10,.10)*bar(p.x,0.,3.4,1.2)*WHITE; }
    else { v += .12*smoothstep(-1.,4.,p.y)*side; v += .75*bar(p.x,-2.6+s*2.,.55,.5)*bar(p.y,1.8,1.4,1.)*VIOLET; v += 1.5*bar(p.x,2.5+s*2.,.10,.12)*bar(p.y,1.,2.,1.)*AMBER; }
  } else if(t==k.x){
    v += .46*smoothstep(3.6,-.5,abs(p.z+1.2-s))*smoothstep(-3.,3.,p.y)*side; v += 2.2*bar(p.z,-1.4+s*1.2,.22,.2)*bar(p.y,.8,2.4,.8)*WHITE; v += 1.6*bar(p.z,2.1-s,.12,.12)*bar(p.y,.8,2.8,.8)*AMBER;
  } else if(d.y>0.){ v += .38*smoothstep(4.,.5,abs(p.z+.8))*side; v += 3.*bar(p.z,-.9+s*.6,.20,.16)*bar(p.x,0.,3.6,1.)*WHITE; v += 1.2*bar(p.x,s*2.4,.24,.2)*VIOLET; }
  return v*uPower;
}
vec3 picture(vec3 o, vec3 d, out bool hit){
  hit = false; if(uScreen.w<=0.) return vec3(0.);
  float t = (-.42-o.z)/d.z; if(t<=0.) return vec3(0.);
  vec2 p = (o.xy+d.xy*t-vec2(0.,uScreen.x))/uScreen.yz;
  if(max(abs(p.x),abs(p.y))>1.) return vec3(0.);
  vec2 q = (abs(p)-1.)*uScreen.yz+.03; if(q.x>0.&&q.y>0.&&length(q)>.03) return vec3(0.);
  hit = true; vec3 c = texture(uPicture,vec2(p.x,p.y)*vec2(.5,-.5)+.5).rgb; 
  // Undo the film curve applied at the end, so the recording keeps its own colours.
  vec3 y = min(pow(c,vec3(2.2)),.93), a = 2.51-2.43*y, b = .03-.59*y; return (-b+sqrt(b*b+.56*y*a))/(2.*a)*uScreen.w;
}
// The pyramid stands on light, which leaks out around its foot.
vec3 glow(vec3 p){
#ifdef PRISM
  float c = cos(uTurn), s = sin(uTurn); vec2 q = abs(mat2(c,s,-s,c)*p.xz); float edge = max(q.x,q.y)-HALF;
  vec3 tint = mix(vec3(.62,.16,1.7),vec3(1.5,.22,1.5),.5+.5*sin(p.x*2.2));
  // Inside, only a strip along the edge is lit, so the faces stay dark.
  return edge<0. ? tint*.9*exp(edge*34.)+mix(BLUE,VIOLET,smoothstep(-.5,.5,p.x-p.z))*.028 : tint*(.6*exp(-edge*26.)+.035*exp(-edge*3.4));
#else
  return vec3(0.);
#endif
}
vec3 around(vec3 o, vec3 d, vec3 w){
  bool hit; vec3 c = picture(o,d,hit); if(hit) return c*w;
  // The meeting point is a lamp of its own once it is lit.
  float along = dot(-o,d); float miss = length(o+d*along);
  float spark = along>0. ? uStar*(1.1*exp(-miss*miss*260.)+.09*exp(-miss*6.)) : 0.;
  if(d.y<0.){ float t = (FLOOR-o.y)/d.y; vec3 p = o+d*t; if(max(abs(p.x),abs(p.z))<5.) { return w*(studio(p,reflect(d,vec3(0.,1.,0.)))*.10+glow(p)*2.4+spark); } }
  return w*(studio(o,d)+spark);
}
float fresnel(float c, float n){ float r = (1.-n)/(1.+n); r*=r; return r+(1.-r)*pow(1.-c,5.); }
vec3 spectrum(float x){ // 0 deep red, 1 violet
  vec3 c = vec3(exp(-pow((x-.16)/.17,2.))+.32*exp(-pow((x-.98)/.13,2.)), exp(-pow((x-.44)/.16,2.)), exp(-pow((x-.76)/.18,2.)));
  return c/vec3(.335,.283,.318);
}
mat3 yaw(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
// Colour carried by one ray. False when it meets nothing.
bool stone(vec3 o, vec3 d, float phase, out vec3 colour, out float dist){
  colour = vec3(0.); dist = 1e9; int which = -1; vec3 n, no;
  for(int s=0;s<STONES;s++){ float side = s==0?1.:-1.; mat3 m = yaw(-uTurn*side);
    vec3 oo = o; oo.x = oo.x*side+uGap; vec3 dd = d; dd.x*=side; oo = m*oo; dd = m*dd; float t;
    vec3 mid = AROUND.xyz-oo; float near = dot(mid,dd); if(dot(mid,mid)-near*near>AROUND.w) continue;
    if(enter(oo,dd,t,no) && t<dist){ dist = t; which = s; n = no; } }
  if(which<0) return false;
  float side = which==0?1.:-1.; mat3 m = yaw(-uTurn*side), back = transpose(m);
  vec3 p = o+d*dist; p.x = p.x*side+uGap; vec3 dl = d; dl.x*=side; p = m*p; dl = m*dl;
  #define WORLD(P,D) vec3 wp = back*(P); wp.x=(wp.x-uGap)*side; vec3 wd = back*(D); wd.x*=side;
  float c = -dot(n,dl), F = fresnel(c,1.53);
  // Real glass has slightly rounded edges; they catch every lamp in the room.
  vec3 round_ = n; float edge = 0.; const float RADIUS = .0085;
  for(int i=0;i<PLANES;i++){ float g = plane[i].w-dot(plane[i].xyz,p); if(g<RADIUS && dot(plane[i].xyz,n)<.999){ float k = 1.-g/RADIUS; round_ += plane[i].xyz*k; edge = max(edge,k); } }
  { vec3 nn = normalize(round_); if(dot(nn,dl)>-.02) nn = n; WORLD(p,reflect(dl,nn)) colour += mix(F,.62,edge)*around(wp,wd,vec3(1.)) + edge*edge*.10*uPower; }
  for(int w=0;w<uWaves;w++){
    float x = (float(w)+phase)/float(uWaves), ior = mix(1.475,1.60,x); vec3 weight = spectrum(x)/float(uWaves)*(1.-F);
    vec3 q = p, r = refract(dl,n,1./ior), sum = vec3(0.); float power = 1.;
    for(int b=0;b<9;b++){
      vec3 e; float t = leave(q,r,e); q += r*t; power *= exp(-t*.10);
      vec3 outward = refract(r,-e,ior);
      if(dot(outward,outward)>.5){ float f = fresnel(dot(outward,e),ior); WORLD(q,outward) sum += power*(1.-f)*around(wp,wd,weight); power *= f; }
      if(power<.03) break;
      r = reflect(r,e); q -= e*1e-4;
    }
    colour += sum;
  }
  return true;
}
void main(){
  cut();
  float h1 = hash(gl_FragCoord.xy+uSeed*17.13), h2 = hash(gl_FragCoord.yx+uSeed*31.7+9.1), h3 = hash(gl_FragCoord.xy*1.37+uSeed*5.3+4.7);
  vec2 xy = (gl_FragCoord.xy+uJitter-.5*uSize)/uSize.y*2.;
  vec3 f = normalize(uLook-uEye), rt = normalize(cross(f,vec3(0.,1.,0.))), up = cross(rt,f);
  vec3 o = uEye, d = normalize(f*uZoom+rt*xy.x+up*xy.y);
  if(uAperture>0.){ vec3 focus = o+d*(uFocus/dot(d,f)); float a = h1*6.2832, r = sqrt(h2)*uAperture; o += (rt*cos(a)+up*sin(a))*r; d = normalize(focus-o); }
  vec3 c = vec3(0.); float t; bool shown;
  if(!stone(o,d,h3,c,t)){
    c = picture(o,d,shown);
    if(!shown && d.y<0.){
      // Polished black floor: sharp where the glass stands, softer further down.
      float k = (FLOOR-o.y)/d.y; vec3 p = o+d*k; vec3 r = reflect(d,vec3(0.,1.,0.));
      float rough = .034; float a = h1*6.2832, m = sqrt(-log(1.-h2*.97))*rough;
      r = normalize(r+vec3(cos(a)*m,0.,sin(a)*m*1.6)); vec3 g; float w;
      float F = .26+.60*pow(1.-max(-d.y,0.),6.);
      if(stone(p,r,h3,g,w)) c = g*F*exp(-max(w-.1,0.)*.5);
      else { c = picture(p,r,shown); float rise = (p.z+.42)*-r.y; c *= F*.30*exp(-abs(p.z+.42)*1.1); }
      c += mix(VIOLET,BLUE,smoothstep(-1.6,1.6,p.x))*.011*exp(-dot(p.xz,p.xz)*.5)+glow(p);
    }
  }
  result = vec4(min(c,vec3(8.)),1.);
}`

const SHOW = `#version 300 es
precision highp float;
out vec4 result; uniform sampler2D uSum; uniform vec2 uSize; uniform vec3 uSpot; uniform float uStar, uLine, uFloorY, uSeed, uFade, uScale;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uSeed)*43758.5453); }
vec3 flare(vec2 p, float k){ // small star: a hard core, two thin rays, a trace of colour
  p /= uScale; p.x = max(abs(p.x)-uLine,0.)*sign(p.x); float r = length(p);
  vec3 c = vec3(1.)*(9.*exp(-r*r*42000.)+.000028/(r*r+.00006)+.0028*exp(-r*15.));
  float h = exp(-abs(p.y)*760.)*exp(-abs(p.x)*17.), v = exp(-abs(p.x)*900.)*exp(-abs(p.y)*34.)*exp(-uLine*120.);
  c += vec3(.80,.92,1.)*h*.75+vec3(1.)*v*.5;
  c += vec3(.35,.62,1.)*exp(-pow((r-.055)/.016,2.))*.010+vec3(1.,.55,.25)*exp(-pow((r-.082)/.014,2.))*.007;
  return c*k; }
void main(){
  vec4 s = texture(uSum,gl_FragCoord.xy/uSize); vec3 c = s.rgb/max(s.a,1.);
  vec2 p = (gl_FragCoord.xy-uSpot.xy)/uSize.y;
  if(uStar>0.){ c += flare(p,uStar); vec2 q = vec2(p.x,(gl_FragCoord.y-uFloorY)/uSize.y);
    c += vec3(.85,.93,1.)*uStar*.055*exp(-abs(q.x)*90./uScale)*exp(-max(-q.y,0.)*9.)*smoothstep(.0,-.03,q.y); }
  c *= uFade; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c = pow(clamp(c,0.,1.),vec3(1./2.2));
  c += (hash(gl_FragCoord.xy)-.5)*.016; c = max(c,vec3(.0196)*uFade);
  result = vec4(c,1.);
}`

type Numbers = readonly number[];
type Program = { p: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

const TRIANGLE = "#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.); }";

/** Some browsers draw this with the processor instead, which would hold up the whole page. */
export function hasChip(gl: WebGL2RenderingContext) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(chip);
}

export class Glass {
  /** What can change from picture to picture. */
  scene = {
    ...{ eye: [0, 0, 5.2] as Numbers, look: [0, 0, 0] as Numbers, zoom: 3.4, gap: 0, turn: 0, lamp: 0 },
    ...{ power: 1, star: 1, line: 0, fade: 1, waves: 6, screen: [0, 1, 0.56, 0] as Numbers },
  };
  width = 0;
  height = 0;
  private passes = 0;
  private seed = 0;
  private texture?: WebGLTexture;
  private readonly sum: WebGLFramebuffer;
  private readonly none: WebGLVertexArrayObject;
  private readonly picture: WebGLTexture;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly gl: WebGL2RenderingContext,
    private readonly trace: Program,
    private readonly show: Program,
  ) {
    this.sum = gl.createFramebuffer();
    this.none = gl.createVertexArray();
    this.picture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 22, 255]));
  }

  /** Fails where there's no graphics chip to do it: there the page shows a still. */
  static async create(canvas: HTMLCanvasElement, shape: "x" | "prism" = "x") {
    const gl = canvas.getContext("webgl2", {
      ...{ antialias: false, alpha: false, preserveDrawingBuffer: true },
      ...{ powerPreference: "high-performance", failIfMajorPerformanceCaveat: true },
    });
    if (!gl?.getExtension("EXT_color_buffer_float") || !gl.getExtension("EXT_float_blend")) {
      throw new Error("WebGL2 with float targets is not available");
    }
    if (!hasChip(gl)) throw new Error("No graphics chip");
    const [trace, show] = await Promise.all([build(gl, shape === "prism" ? TRACE.replace("\n", "\n#define PRISM\n") : TRACE), build(gl, SHOW)]);
    return new Glass(canvas, gl, trace, show);
  }

  resize(width: number, height: number) {
    const { gl, texture: old } = this;
    this.width = this.canvas.width = width;
    this.height = this.canvas.height = height;
    this.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
    if (old) gl.deleteTexture(old);
    this.passes = 0;
  }

  /** The recording, seen through the glass and in the floor. */
  setPicture(source: TexImageSource) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  }

  /** Where a point of the scene lands, in pixels from the bottom left. */
  private project(point: Numbers) {
    const { eye, look, zoom } = this.scene;
    const sub = (a: Numbers, b: Numbers) => a.map((value, i) => value - b[i]);
    const dot = (a: Numbers, b: Numbers) => a.reduce((sum, value, i) => sum + value * b[i], 0);
    const unit = (a: Numbers) => a.map((value) => value / Math.hypot(...a));
    const cross = (a: Numbers, b: Numbers) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const forward = unit(sub(look, eye));
    const right = unit(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    const from = sub(point, eye);
    const depth = dot(from, forward);
    const half = (zoom * this.height) / 2 / depth;
    return [this.width / 2 + dot(from, right) * half, this.height / 2 + dot(from, up) * half, depth];
  }

  /** Adds one picture to the average. 0 starts over, up to 1 lets the old one fade. */
  add(keep = 1) {
    const { gl, scene } = this;
    const { p, at } = this.trace;
    const n = ++this.seed;
    const radical = (base: number, index: number) => {
      let [share, sum] = [1, 0];
      for (let i = index; i; i = Math.floor(i / base)) {
        share /= base;
        sum += share * (i % base);
      }
      return sum - 0.5;
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(p);
    gl.bindVertexArray(this.none);
    gl.uniform2f(at("uSize"), this.width, this.height);
    gl.uniform2f(at("uJitter"), radical(2, n % 1024), radical(3, n % 1024));
    gl.uniform3fv(at("uEye"), scene.eye);
    gl.uniform3fv(at("uLook"), scene.look);
    const values = {
      ...{ uZoom: scene.zoom, uAperture: 0, uFocus: 5, uSeed: (n % 1000) + 0.37, uGap: scene.gap },
      ...{ uTurn: scene.turn, uLamp: scene.lamp, uPower: scene.power, uStar: scene.star },
    };
    for (const [name, value] of Object.entries(values)) gl.uniform1f(at(name), value);
    gl.uniform4fv(at("uScreen"), scene.screen);
    gl.uniform1i(at("uPicture"), 1);
    gl.uniform1i(at("uWaves"), scene.waves);
    if (keep === 0 || !this.passes) {
      gl.disable(gl.BLEND);
      this.passes = 0;
    } else {
      gl.enable(gl.BLEND);
      gl.blendColor(keep, keep, keep, keep);
      gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
    this.passes++;
  }

  present() {
    const { gl, scene } = this;
    const { p, at } = this.show;
    const spot = this.project([0, 0, 0]);
    const foot = this.project([0, -0.552, 0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(p);
    gl.bindVertexArray(this.none);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture ?? null);
    gl.uniform1i(at("uSum"), 0);
    gl.uniform2f(at("uSize"), this.width, this.height);
    gl.uniform3fv(at("uSpot"), spot);
    const values = {
      ...{ uStar: scene.star, uLine: scene.line, uFloorY: foot[1], uSeed: this.seed % 997 },
      ...{ uFade: scene.fade, uScale: ((5.2 / spot[2]) * scene.zoom) / 3.4 },
    };
    for (const [name, value] of Object.entries(values)) gl.uniform1f(at(name), value);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** Large programs can take a second to build, so this waits without holding up the page. */
async function build(gl: WebGL2RenderingContext, source: string): Promise<Program> {
  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, TRIANGLE], [gl.FRAGMENT_SHADER, source]] as const).map(([kind, text]) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join() || "The glass couldn't be built");
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    p: program,
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    },
  };
}
