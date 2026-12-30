// Optics pass for the loop. A white beam from the left disperses inside
// the two prisms, with a brief white focus at the contact point.
#include <cstdio>
#include <cmath>
#include <algorithm>
using namespace std;
constexpr int w=1600,h=900;
constexpr float tau=6.283185307f;
unsigned char pixels[h][w][3];
float sq(float n){return n*n;}
float bell(float u){return 1/sq(1+sq(u));}
int main(int argc,char**argv){
 int frame=argc>1?atoi(argv[1]):0;
 while(fread(pixels,1,sizeof pixels,stdin)==sizeof pixels){
  const float t=frame++/240.f;
  float a=t*tau;
  float sweep=sin(a),focus=sq(.5f+.5f*cos(a));
  float width=5.72f+.17f*(1-cos(a));
  #pragma omp parallel for
  for(int i=0;i<h;i++){
   for(int j=0;j<w;j++){
    float x=(j-w*.5f)/w*width, y=(h*.45f-i)/w*width;
    float ax=fabsf(x),side=x<0?-1.f:1.f;
    float ray=bell((x-3.6f*sweep)/1.6f)*focus;
    float inside=clamp((2.055f-ax)*8.f,0.f,1.f);
    float height=(.03f+.25f*ax);
    float rim=bell((fabsf(y)-.511f*ax)*32);
    float glow=bell((ax-1.85f)*2.8f)*bell((y+1.06f)*6.5f);
    for(int b=0;b<3;b++){
     float off=(1-b)*side;
     float v=y+(.035f+.086f*off)*ax+.045f*ax*sweep;
     float scatter=bell(v/height);
     float light=(.08f+.29f*ray)*inside*scatter*bell((ax-1.8f)*.9f);
     light+=ray*.42f*bell(v/(.008f+.048f*ax))*inside;
     light+=.14f*ray*inside*bell(v/(.0019f+.0015f*ax));
     light+=.52f*bell(x*10)*bell(y*10)+.62f*focus*bell(x*4)*bell(y*100);
     light+=.19f*glow*bell((x-2.1f*off+.12f*sweep)*5);
     light+=.55f*rim*bell((x-2.4f*sweep-.15f*off)*6);
     auto& c=pixels[i][j][b];
     float value=c/255.f;
     float out=1-(1-value)/(1+light);
     c=255*clamp(out,0.f,1.f)+.5f;
    }
   }
  }
  fwrite(pixels,1,sizeof pixels,stdout);
 }
}
