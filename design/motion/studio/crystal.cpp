// A pair of cut optical prisms in a moving strip-light studio.
// Render linear radiance in three wavelength bands before tonemapping.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
using namespace std;
constexpr float PI=3.14159265f;
inline float sq(float a){return a*a;}
inline float clamp1(float x){return clamp(x,0.f,1.f);}
struct V{
 float x,y,z;
 V operator+(V a)const{return {x+a.x,y+a.y,z+a.z};}
 V operator*(float a)const{return{x*a,y*a,z*a};}
 float dot(V a)const{return x*a.x+y*a.y+z*a.z;}
 V norm()const{return (*this)*(1/sqrtf(dot(*this)));}
 V yaw(float c,float s)const{return {x*c+z*s,y,z*c-x*s};}
};
constexpr float depth=.335f, spanX=2.08f, slope=.535f, corner=.053f;
struct Plane{V n;float d;};
struct Body{
 Plane faces[24];int N=0;
 void add(V v,float h){float k=1/sqrtf(v.dot(v));faces[N++]={v*k,h*k};}
 Body(){
  add({1,0,0},spanX); add({-slope,1,0},0);add({-slope,-1,0},0);
  for(float z:{1.f,-1.f}){
   add({0,0,z},depth);
   for(int i=0;i<3;i++){
    Plane f=faces[i];
    add(f.n+V{0,0,z},f.d+depth-.083f);
   }
   add({.61f,z,0},spanX*(slope+.61f)-corner);
  }
  add({-1,0,0},-.012f);
 }
 // Distances to neighbouring facets give a polished radius along every cut.
 V normal(int j,V q,float& edge)const{
  V n=faces[j].n;float closest=.0105f;
  for(int i=0;i<N;i++)if(i!=j){
   float a=faces[i].d-faces[i].n.dot(q);
   if(a<.0105f){
    closest=min(closest,a);
    n=n+faces[i].n*sq(1-clamp1(a/.0105f));
   }
  }
  edge=1-clamp1(closest/.0105f);
  return closest<.0105f?n.norm():n;
 }
} body;
struct Studio{
 float c,s,t,side,travel,gap;
 Studio(float a,float dir){
  side=dir;t=a;
  float angle=.105f+.30f*sinf(a)*dir+.06f*sinf(2*a);
  c=cosf(angle);s=sinf(angle);
  gap=-.008f+(depth-.10f)*fabsf(s);
  travel=.5f+.5f*cosf(a+.65f*dir);
 }
 inline float lamp(float x,float w)const{
  float q=sq(x/w);return 1/(1+q*q);
 }
 float radiance(V q,V ray,int band)const{
  V d=ray.yaw(c,-s);
  V p=q.yaw(c,-s);
  float shift=(band-1)*.085f;
  float u=p.x*.31f+d.x*side+.38f*d.y+.12f*p.y;
  float v=d.y+.2f*p.y;
  float key=.42f+.6f*sinf(t+side*.6f);
  float a=lamp(u-key-shift,.075f)+.02f*lamp(u-key,.21f);
  float b=lamp(v+.38f+.16f*sinf(t)-shift*.55f,.065f);
  float rim=lamp(u+.85f-.4f*cosf(t)+shift,.13f);
  float dark=clamp1((.91f-fabsf(d.z))*5.f);
  float strip=p.x+.32f*side*p.y-.6f-2.1f*sinf(t+side*.2f);
  float soft=.028f*lamp(strip-shift*.35f,.23f)+.005f*lamp(strip,.5f);
  return .00006f+soft*(d.z>.9f?1.f:0.f)+dark*(.004f+2.8f*a+.55f*b+1.6f*rim+1.4f*lamp(v-.88f,.03f));
 }
 float trace(V o,V d,int band)const{
  float eta=1.485f+.035f*band,weight=1,col=0;
  for(int k=0;k<8;k++){
   int j=-1;float far=1000.f,near=-1000.f;
   for(int i=0;i<body.N;i++){
    auto f=body.faces[i];float v=f.n.dot(d);
    float dist=(f.d-f.n.dot(o))/v;
    if(v>0){
     if((!k||dist>.0001f)&&dist<far){far=dist;if(k)j=i;}
    }else if(!k&&dist>near){near=dist;j=i;}
   }
   if(j<0||(!k&&far<near))break;
   o=o+d*(k?far:near);
   float edge;V n=body.normal(j,o,edge);
   if(k){ n=n*(-1); if(n.dot(d)>0)n=body.faces[j].n*(-1); }
   float h=clamp1(-n.dot(d));
   V refl=d+n*(2*h);
   float r=k?eta:1/eta,disc=1-r*r*(1-h*h);
   float F=.044f+.956f*sq(sq(1-h))*(1-h);
   float u=o.x/spanX;
   float line=u+o.y*.16f+side*.15f;
   float color=(band-1)*.067f;
   float caustic=lamp(line-travel-color,.062f)+lamp(line+.46f-travel+color,.042f);
   float glint= .16f+1.4f*caustic+1.6f*lamp(line-travel,.019f);
   col+=weight*edge*glint; if(k&&edge>.54f){col+=weight*edge*.17f;break;}
   if(disc>0){
    V trans=d*r+n*(r*h-sqrtf(disc));
    if(k){col+=weight*(1-F)*radiance(o,trans,band);weight*=F;}
    else{
     col+=F*radiance(o,refl,band);
     weight=1-F;d=trans;continue;
    }
   }
   d=refl;weight*=.86f;if(weight<.007f)break;
  }
  return col;
 }
};
#ifndef WIDTH
#define WIDTH 1600
#endif
constexpr int W=WIDTH,H=W*9/16;
constexpr int frames=240;
unsigned char rgb[H][W][3];
int main(int argc,char**argv){
 for(int frame=argc>1?atoi(argv[1]):0;frame<(argc>1?atoi(argv[1])+1:frames);frame++){
  float a=2*PI*frame/frames;
  Studio glass[2]={{a,-1},{a,1}};
  float stage=5.72f+.17f*(1-cosf(a));
  #pragma omp parallel for schedule(dynamic,4)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){
   const Studio& g=glass[x>=W/2];
   float X=fabsf((x+.5f-W/2)*stage/W),Y=(H*.45f-y-.5f)*stage/W;
   float flare=.27f+.75f*sq(sq(sq(.5f+.5f*cosf(a))));
   float beam=(flare+.17f)*(.00092f/(.00005f+sq(X)+sq(Y))+1.8f/(1+sq(X*340)+sq(Y*35))+1.7f/(1+sq(Y*400)+sq(X*24))+.12f/(1+sq(Y*260))/(1+sq(X*3)));
   float val[3]={beam,beam,beam};
   if(X<2.36f&&Y<1.33f&&(Y<0?min(-Y,fabsf(Y+2.142f)):Y)<X*.72f+.16f){
    for(int mirror=0;mirror<2;mirror++){if(mirror?Y>-.89f:Y< -1.26f) continue;
    V o=V{-g.gap,mirror?-3.39f:1.22f,13.f}.yaw(g.c,g.s);
    for(int m:{-1,1}){
     float dy=Y+m*stage/W*.25f-1.22f;
     V d=V{X+m*stage/W*.25f,mirror?-dy:dy,-13}.norm().yaw(g.c,g.s);
     for(int b=0;b<3;b++)val[b]+=.5f*g.trace(o,d,b)*(mirror?.33f/(1+sq((Y+1.07f)*7)):1);
    }
   }
   }
   float floorY=Y+1.095f;
   for(int b=0;b<3;b++){
    // Dispersed caustics from the lower bevels
    float band=b-1;
    float hit=1.86f+.22f*sinf(a+g.side)+band*.16f*g.side;
    float z=1/(1+sq(floorY*(floorY>0?42:4.5f)));
    float glow=.36f/(1+sq((X-hit)*9))+.06f/(1+sq((X-1.25f-.36f*band)*5));
    val[b]+=glow*z*(.14f+.34f*sq(cosf(a+g.side)));
    val[b]+=.09f/(1+sq(floorY*145)+sq((X-2.06f)*6));
   }
   float mid=.28f*val[0]+.55f*val[1]+.17f*val[2];
   for(int b=0;b<3;b++){
    float intensity=max(val[b]*.58f,1.58f*val[b]-.58f*mid);
    rgb[y][x][b]=255*sqrtf(1-expf(-intensity*1.22f));
   }
  }
  // Rough black table, increasing blur with reflection distance
  unsigned char row[W][3];
  for(int y=0;y<H;y++){
   float fall=(y-H*.45f)*stage/W-1.08f;
   if(fall<=0)continue;
   int r=1+fall*W*.13f;
   for(int x=0;x<W;x++) for(int b=0;b<3;b++){
    float tot=0;
    for(int m=-r;m<=r;m++)tot+=rgb[y][clamp(x+m,0,W-1)][b]*(r+1-abs(m));
    row[x][b]=tot/sq(r+1);
   }
   copy(&row[0][0],&row[0][0]+W*3,&rgb[y][0][0]);
  }
  fwrite(rgb,1,sizeof rgb,stdout);
 }
}
