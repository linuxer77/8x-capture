#include <cmath>
#include <cstdio>
#include <algorithm>
using namespace std;
struct V{float x,y,z;
 V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}
 V operator*(float a)const{return{x*a,y*a,z*a};}
 float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
 V unit()const{return *this*(1/sqrt(dot(*this)));}
 V rot(float c,float s)const{return{x*c+z*s,y,z*c-x*s};}
};
struct Plane{V n;float h;};
struct Prism{
 Plane p[16];int k=0;
 void add(V n,float d){float l=sqrt(n.dot(n));p[k++]={n*(1/l),d/l};}
 Prism(){
 add({1,0,0},1.85);add({-.6,1,0},0);add({-.6,-1,0},0);
 for(int i:{-1,1}){add({0,0,float(i)},.24);
 for(int j=0;j<3;j++)add(p[j].n+V{0,0,float(i)},p[j].h+.18);
 add({1,float(i),0},2.89);}
 add({-1,0,0},-.024);
 }
} prism;
float sq(float x){return x*x;}
float light(V v,float t,int b){
 float u=v.x+.42*v.y+.14*v.z+.068*(b-1);
 float f=fabs(u-.6*t);
 if(fabs(v.z)>.90)return .0003;return .0003+.022/(.03+80*sq(f-.18))+.26/(.035+140*sq(f-.27))+.18/(.03+250*sq(v.y-.72+.16*t))+.16/(.04+90*sq(v.z+.83));
}
float trace(V o,V d,float c,float s,float t,int b){
 float eta=1.48+.034*b,weight=1,col=0;
 for(int step=0;step<8;step++){
 float dist=step?1e5:-1e5,far=1e5;V n{};
 for(int j=0;j<prism.k;j++){
 auto a=prism.p[j];float v=a.n.dot(d),l=(a.h-a.n.dot(o))/v;
 if(step){if(v>0&&l<dist)dist=l,n=a.n*(-1);}
 else if(v<0){if(l>dist) dist=l,n=a.n;}else far=min(far,l);
 }
 if(!step&&dist>=far)return 0;
 o=o+d*dist;float h=-n.dot(d),r=step?eta:1/eta,q=1-r*r*(1-h*h);
 V refl=d+n*(2*h);
 float F=.045+.955*sq(sq(1-h))*(1-h);
 if(q>0){
 V out=d*r+n*(r*h-sqrt(q));
 if(step){col+=weight*(1-F)*light(out.rot(c,-s),t,b);weight*=F;}
 else{col=F*light(refl.rot(c,-s),t,b);weight=1-F;d=out;continue;}
 }
 d=refl;weight*=.94;if(weight<.012)break;
 }
 return col;
}
const int W=1440,H=810;
unsigned char rgb[H][W][3];
int main(int argc,char**argv){
 for(int frame=0;frame<(argc>1?1:180);frame++){
 float a=frame*6.2831853/180,t=sin(a),gap=.025+.21*sq(1-cos(a));
 #pragma omp parallel for
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 float X=fabs(x-W*.5f)/235,Y=(H*.5f-y)/235;
 float angle=.23*t+.075*(x<W/2?1:-1),c=cos(angle),s=sin(angle);
 V o=V{-gap,0,10}.rot(c,s);
 for(int b=0;b<3;b++){
 float val=0;
 for(int m:{-1,1}){
 V d=V{X+.001f*m,Y+.001f*m,-10}.unit().rot(c,s);
 val+=trace(o,d,c,s,t,b)*.5;
 }
 val+=.8*expf(-gap*20)/(1+480*(X*X+Y*Y));
 rgb[y][x][b]=255*sqrtf(1-expf(-val*1.3));
 }}
 fwrite(rgb,1,sizeof rgb,stdout);
 }}
