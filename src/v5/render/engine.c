// BikeHelper. A freestanding, local WebAssembly kernel. Paths and memory
// belong to one display. No imports, clocks, I/O or calls into JavaScript.
#define API(name) __attribute__((export_name(#name)))
typedef unsigned int uint;
typedef struct { float x,y,z; } V3;
static inline V3 sub(V3 a,V3 b){return (V3){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V3 cross(V3 a,V3 b){
    return (V3){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};
}
static inline float dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V3 mul(V3 a,float s){return (V3){a.x*s,a.y*s,a.z*s};}
static inline V3 unit(V3 v){
    float q=dot(v,v);
    return mul(v,q>1e-28f?1.f/__builtin_sqrtf(q):0);
}
static inline float minf(float a,float b){return a<b?a:b;}
static inline float maxf(float a,float b){return a>b?a:b;}

// Indices always refer back to the real vertices. A collapsed edge keeps
// one of its endpoints. Distances are measured in physical units after the
// nonuniform scales of the source mesh, never on the screen silhouette.
typedef struct {
    V3 p;
    int parent,same,head,mark;
    float cost;
    int to;
    // Sum of squared distances to the incident face planes. The origin of
    // each form is the local vertex, so tiny fastener details retain precision.
    float xx,xy,xz,yy,yz,zz,bx,by,bz,c,w;
} Node;
typedef struct {uint a,b,c;} Tri;
static inline float penalty(Node *p,V3 d){
    return d.x*(p->xx*d.x+2*(p->xy*d.y+p->xz*d.z+p->bx))+
           d.y*(p->yy*d.y+2*(p->yz*d.z+p->by))+
           d.z*(p->zz*d.z+2*p->bz)+p->c;
}
static inline void plane(Node *p,V3 n){
    p->xx+=n.x*n.x;p->xy+=n.x*n.y;p->xz+=n.x*n.z;
    p->yy+=n.y*n.y;p->yz+=n.y*n.z;p->zz+=n.z*n.z;p->w+=1;
}
static inline void collapse(Node *a,Node *b){
    V3 d=sub(b->p,a->p);
    b->c+=penalty(a,d);
    b->bx+=a->bx+a->xx*d.x+a->xy*d.y+a->xz*d.z;
    b->by+=a->by+a->xy*d.x+a->yy*d.y+a->yz*d.z;
    b->bz+=a->bz+a->xz*d.x+a->yz*d.y+a->zz*d.z;
    b->xx+=a->xx;b->xy+=a->xy;b->xz+=a->xz;b->yy+=a->yy;b->yz+=a->yz;b->zz+=a->zz;b->w+=a->w;
}
static inline void edge(Node *s,int i,int j,float limit){
    Node *a=&s[i],*b=&s[j];
    V3 d=sub(b->p,a->p);
    // Bound collapses across long coplanar edges as well as creases.
    float l=dot(d,d)*.00013f;
    if(l>=limit)return;
    float c=l+(penalty(a,d)+b->c)/(a->w+b->w);
    if(c<a->cost){a->cost=c;a->to=j;}
    c=l+(penalty(b,mul(d,-1))+a->c)/(a->w+b->w);
    if(c<b->cost){b->cost=c;b->to=i;}
}
static inline int representative(Node *nodes,int i){
    int v=i;
    while(nodes[v].parent!=v)v=nodes[v].parent;
    return nodes[i].parent=v;
}
static inline uint variant(Node *nodes,V3 *normals,int i){
    int root=representative(nodes,i);
    int best=root;
    float cosine=dot(normals[i],normals[root]);
    for(int j=nodes[root].same;j>=0&&cosine<.99995f;j=nodes[j].same){
        float c=dot(normals[i],normals[j]);
        if(c>cosine){best=j;cosine=c;}
    }
    return best;
}
API(workSize) uint workSize(uint n,uint m){
    return n*(sizeof(Node)+sizeof(int))+m*sizeof(Tri);
}
API(reduce) int reduce(V3 *positions,V3 *normals,uint count,Tri *faces,uint n,
          float sx,float sy,float sz,float tolerance,int minimum,Tri *out,Node *s){
    int *buckets=(int*)(s+count);
    Tri *live=(Tri*)(buckets+count);
    V3 origin=positions[0];
    for(uint i=0;i<count;i++)buckets[i]=-1;
    for(uint i=0;i<count;i++){
        V3 p=sub(positions[i],origin);
        p.x*=sx;p.y*=sy;p.z*=sz;
        const int x=__builtin_roundf(p.x*1024.f),y=__builtin_roundf(p.y*1024.f),z=__builtin_roundf(p.z*1024.f);
        uint k=(x*73856093u^y*19349663u^z*83492791u)%count;
        int v=buckets[k];
        while(v>=0){
            V3 d=sub(p,s[v].p);
            if(dot(d,d)<.000001f)break;
            v=s[v].head;
        }
        if(v>=0){
            s[i].parent=v;s[i].same=s[v].same;s[v].same=i;
        }else{
            Node *a=&s[i];
            a->p=p;a->parent=i;a->same=-1;a->head=buckets[k];a->mark=0;
            a->xx=a->xy=a->xz=a->yy=a->yz=a->zz=a->bx=a->by=a->bz=a->c=0;
            a->w=1e-10f;buckets[k]=i;
        }
    }
    int size=0;
    for(uint i=0;i<n;i++){
        int u=s[faces[i].a].parent,v=s[faces[i].b].parent,w=s[faces[i].c].parent;
        if(u==v||v==w||w==u)continue;
        V3 normal=unit(cross(sub(s[v].p,s[u].p),sub(s[w].p,s[u].p)));
        plane(&s[u],normal);plane(&s[v],normal);plane(&s[w],normal);
        live[size++]=(Tri){u,v,w};
    }
    const float limit=tolerance*tolerance;
    for(int pass=1;pass<=16&&size>minimum;pass++){
        for(int i=0;i<size;i++){
            Tri t=live[i];s[t.a].cost=s[t.b].cost=s[t.c].cost=limit;
        }
        for(int i=0;i<size;i++){
            Tri t=live[i];
            edge(s,t.a,t.b,limit);edge(s,t.b,t.c,limit);edge(s,t.c,t.a,limit);
        }
        int budget=(size-minimum)/2,reduced=0;
        for(int i=0;i<size&&reduced<budget;i++){
            Tri t=live[i];int corners[3]={t.a,t.b,t.c};
            for(int j=0;j<3&&reduced<budget;j++){
                Node *a=s+corners[j];
                if(a->cost>=limit||a->mark==pass)continue;
                Node *b=s+a->to;
                if(b->mark==pass)continue;
                if(b->cost<a->cost&&b->to!=corners[j])continue;
                a->mark=b->mark=pass;
                collapse(a,b);a->parent=a->to;reduced++;
            }
        }
        if(!reduced)break;
        int k=0;
        for(int i=0;i<size;i++){
            Tri t=live[i];uint a=s[t.a].parent,b=s[t.b].parent,c=s[t.c].parent;
            if(a!=b&&b!=c&&c!=a)live[k++]=(Tri){a,b,c};
        }
        size=k;
    }
    int k=0;
    for(uint i=0;i<n;i++){
        Tri t=faces[i];
        int a=representative(s,t.a),b=representative(s,t.b),c=representative(s,t.c);
        if(a==b||b==c||c==a)continue;
        out[k++]=(Tri){variant(s,normals,t.a),variant(s,normals,t.b),variant(s,normals,t.c)};
    }
    return k;
}

/* A depth-buffered triangle path for browsers using a software WebGL driver.
   Scene, camera, original normals and pose data are supplied by the same
   objects as the GL path. The kernel is idle on hardware-accelerated GL. */
typedef struct { float e[16]; } M4;
typedef struct {
    V3 *pos,*norm;
    uint *full,n,*lod,m;
    V3 centre,extent;
    float error;
    uint skip,count;
    // Linear vertex colours, or centre/extent pairs for the verge shader.
    V3 *aux;
} Shape;
typedef struct {
    M4 model;
    V3 diffuse; float opacity;
    V3 emit; float rough;
    float metal;
    Shape *shape;
    uint flags;
    uint *texture;
} Draw;
typedef struct {uint r,g,b;} RGB;
typedef struct {
    float x,y,z;V3 rgb;
    uint stamp,lit;
} Point;

// Far scenery shares the photographic palette of the GL shaders. Mountains,
// vegetation and the road are the live scene meshes. Only the sky and
// distant water plane are evaluated analytically along a camera ray.
typedef struct {
    V3 sky,haze,lake,rock,sun,peak,shade,ice,forest,tint,mist;
    float top,dy,phase,cape,axle,trip;
    uint *asphalt;
    float kind;
} Land;
typedef struct {
    M4 proj;
    V3 camera;float near;
    uint width,height;
    uint *pixels;
    float *depth;
    Point *cache;
    uint tick,triangles,vertices,visible;
    float limit;
    Land *land;
    float focal;
} View;
typedef struct {
    V3 x,y,z,w;
} Xf;
static inline V3 add(V3 a,V3 b){return (V3){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline V3 apply(Xf *m,V3 p){
    return add(add(mul(m->x,p.x),mul(m->y,p.y)),add(mul(m->z,p.z),m->w));
}
static inline Xf axes(M4 *m){
    float *e=m->e;
    return (Xf){{e[0],e[1],e[2]},{e[4],e[5],e[6]},{e[8],e[9],e[10]},{e[12],e[13],e[14]}};
}
static inline Xf project(M4 *m,uint w,uint h){
    Xf v;
    float *e=m->e;
    V3 *columns=(V3*)&v;
    for(int i=0;i<4;i++,e+=4){
        columns[i]=(V3){(e[0]+e[3])*(w*.5f),(e[3]-e[1])*(h*.5f),e[3]};
    }
    return v;
}
static inline float film(float x){
    x=maxf(0,x*1.75f);
    float v=x*(x+.0245786f)/(x*(.983729f*x+.432951f)+.238081f);
    float y=__builtin_sqrtf(v);
    return minf(255.f,255.f*y*(1.122f-.122f*y));
}
static inline float highlight(V3 h,V3 n,float rough){
    float k=maxf(0,dot(h,n));
    float d=1-(1-rough)*(k*k/maxf(1e-5f,dot(h,h)));
    return rough/(d*d+.0001f);
}
static inline V3 lighting(Draw *a,V3 n,V3 toEye){
    const V3 key={-.39801488f,.69652603f,.59702231f};
    const V3 fill={.48795004f,.39036003f,.78072006f};
    const V3 rim={.32929278f,.76834982f,-.54882130f};
    float eye=dot(n,toEye);
    if(eye<0&&(a->flags&1)){n=mul(n,-1.f);eye=-eye;}
    float l=maxf(0,dot(n,key)),f=maxf(0,dot(n,fill)),r=maxf(0,dot(n,rim));
    float rough=a->rough*a->rough;
    rough=maxf(.02f,rough*rough);
    float spec=.20f*highlight(add(key,toEye),n,rough)*minf(1,4*l)
              +.115f*highlight(add(fill,toEye),n,rough)*minf(1,4*f)
              +.15f*highlight(add(rim,toEye),n,rough)*minf(1,4*r);
    V3 reflection=sub(mul(n,2*eye),toEye);
    float studio=.27f+.22f*reflection.y+.27f*__builtin_fabsf(reflection.x);
    float edge=1-minf(1,maxf(eye,0));
    float fresnel=.44f*edge*edge*edge*edge*edge;
    float metal=a->metal;
    float glint=(.04f*(1-metal)+fresnel)*(spec+studio);
    float base=(1-metal)*(1-fresnel);
    float ambient=.49f+.058f*n.y;
    float glossy=(spec+studio)*metal*(1-fresnel);
    float red  =base*(ambient*.84f+.796f*l+.287f*f+.480f*r)+glossy;
    float green=base*(ambient*.95f+.674f*l+.404f*f+.595f*r)+glossy;
    float blue =base*(ambient    +.535f*l+.468f*f+.618f*r)+glossy;
    return (V3){film(red*a->diffuse.x+glint+a->emit.x),film(green*a->diffuse.y+glint+a->emit.y),
                film(blue*a->diffuse.z+glint+a->emit.z)};
}
static inline uint color(V3 p){
    return 0xff000000u|(uint)p.x|((uint)p.y<<8)|((uint)p.z<<16);
}
static inline V3 blend(V3 a,V3 b,float t){
    return add(a,mul(sub(b,a),maxf(0,minf(t,1.f))));
}
static inline float hash(uint i){
    i^=i>>16;i*=0x7feb352du;i^=i>>15;i*=0x846ca68bu;i^=i>>16;
    return (float)(i&65535u)/65535.f;
}
static void horizon(View *v){
    Land *l=v->land;
    for(uint y=0;y<v->height;y++){
        float q=l->top+(y+.5f)*l->dy;
        V3 sky=blend(l->haze,l->sky,q*2.7f);
        float depth=0;
        if(q<0){
            depth=-q/maxf(.05f,v->camera.y+1.42f);
            float glint=hash((uint)(-q*3700));
            sky=blend(l->lake,l->mist,maxf(.02f,.69f+q*4.f)+.13f*glint);
        }else{
            float row=hash((uint)(q*240));
            sky=blend(sky,l->ice,.14f*row);
        }
        uint col=color(sky);
        uint offset=v->width*y;
        for(uint x=0;x<v->width;x++){
            v->pixels[offset+x]=col;
            v->depth[offset+x]=depth;
        }
    }
}
static inline float wrap(float x,float length){
    return x-__builtin_floorf(x/length)*length;
}
// A repeating, weathered track surface, in metres. Lines, stencils and
// brake markers remain at fixed distances as the ground passes the tyres.
API(track) void track(uint *out,uint kind,uint land,uint wet,uint *mark,V3 *tint){
    for(uint j=0;j<256;j++)for(uint i=0;i<1024;i++){
        float x=i*.015625f,y=(j-128.f)*.0171875f,z=__builtin_fabsf(y);
        float grain=hash(i+1024*j),cloud=hash(i/8+(j/7)*158);
        float patch=hash(i/16+(j/14)*73);
        V3 white={239,229,203},yellow={244,185,69},dark={83,94,102};
        V3 stone={153,125,90};
        V3 c=land==3?(V3){151,76,68}:dark;
        if(z>1.96f||kind==1){
            c=stone;
            if(kind==1){
                float r=__builtin_fabsf(z-.74f+.058f*patch);
                c=blend(c,(V3){112,94,66},1-r*3.2f);
                c=blend(c,(V3){83,105,56},1-z*4.f);
            }
            c=mul(c,.59f+.53f*grain+.24f*cloud+.09f*patch);
        }else{
            c=mul(c,.79f+grain*.28f+.12f*cloud+.067f*patch-.08f*maxf(0,1-__builtin_fabsf(z-.68f)*4));
            float paint=.59f+grain*.34f;
            if(z>1.76f&&z<1.825f)c=blend(c,white,paint);
            if(kind!=3){
                if(land==0&&z>1.54f&&z<1.735f)c=blend(c,(V3){35,163,151},paint);
                if(land==1&&__builtin_fabsf(y+1.09f)<.031f&&wrap(x+.5f,4)<2)c=blend(c,yellow,paint);
                if(land==2&&z>1.41f&&z<1.72f)c=blend(c,(V3){41,143,144},paint);
                if((land==0&&__builtin_fabsf(z-1.53f)<.014f)||(land==2&&__builtin_fabsf(z-1.39f)<.015f))c=blend(c,white,paint);
            }
            if(__builtin_fabsf(z-1.884f)<.026f&&wrap(x+1.075f,4)<.15f)c=yellow;
            if(z>1.93f)c=(V3){154,151,139};
            if(!kind&&mark&&z<.56f&&__builtin_fabsf(x-3.8f)<1.075f){
                uint col=(uint)((y/1.12f+.5f)*mark[0]),row=(uint)((.5f-(x-3.8f)/2.15f)*mark[1]);
                if(col<mark[0]&&row<mark[1]&&mark[2+col+mark[0]*row]>>24)c=blend(c,white,paint);
            }
        }
        if(wet)c=mul(c,.74f+grain*.084f);
        c.x*=tint->x;c.y*=tint->y;c.z*=tint->z;
        out[j*1024+i]=color(c);
    }
}
static inline uint mix(uint bg,uint fg,uint a){
    if(!a)return bg;
    uint background=bg>>24;
    if(a>=255||!background)return (fg&0xffffffu)|(a<<24);
    // ImageData is straight alpha. Layered contact shadows over the
    // transparent work mat must not turn into opaque black patches.
    uint opacity=255;
    if(background!=255){
        opacity=a+((255-a)*background+127)/255;
        a=(a*256u+opacity/2)/opacity;
    }
    uint inv=256-a;
    uint rb=(((bg&0xff00ffu)*inv+(fg&0xff00ffu)*a)>>8)&0xff00ffu;
    uint g=(((bg&0xff00u)*inv+(fg&0xff00u)*a)>>8)&0xff00u;
    return rb|g|(opacity<<24);
}
static inline V3 change(V3 a,V3 b,V3 c,float k,float l){
    return add(mul(sub(b,a),k),mul(sub(c,a),l));
}

typedef struct {Xf pos,normal,project;int two;V3 depth;float bias;} Body;
static inline void shade(View *v,Body *m,Draw *d,Point *p){
    if(p->lit==v->tick)return;
    uint i=p-v->cache;
    p->lit=v->tick;
    if(d->flags&32){
        V3 pt=d->shape->pos[i];
        p->rgb=(V3){(pt.x+v->land->trip)*64.f*p->z,(pt.z*58.181818f+128.f)*p->z,pt.y*p->z};
    }else if(d->flags&64){
        V3 col=d->shape->norm[i];
        float mist=minf(.74f,maxf(0,1.f/p->z-5)*.0067f);
        p->rgb=blend((V3){col.x*d->diffuse.x,col.y*d->diffuse.y,col.z*d->diffuse.z},v->land->mist,mist);
    }else if(d->flags&256){
        Land *l=v->land;
        V3 pt=d->shape->pos[i];
        float h=pt.y/maxf(1.f,__builtin_sqrtf(pt.x*pt.x+pt.z*pt.z));
        float r=hash((uint)(pt.x+205)*531u+(uint)(pt.z+210));
        V3 c=blend(l->shade,l->peak,.12f+.55f*r+1.6f*h);
        c=blend(c,l->ice,39.f*(h-.082f)+1.4f*r-.8f);
        c=blend(c,l->forest,1.25f-20.f*h);
        p->rgb=blend(c,l->mist,d->rough);
    }else if(d->texture){
        V3 pt=d->shape->norm[i];
        p->rgb=(V3){pt.x*p->z,pt.y*p->z,0};
    }else if(d->flags&2)p->rgb=d->diffuse;
    else{
        V3 n=unit(apply(&m->normal,d->shape->norm[i]));
        V3 point=apply(&m->pos,d->shape->pos[i]);
        V3 eye=unit(sub(v->camera,point));
        if(d->flags&4096&&d->shape->aux){
            Draw cloth=*d;
            V3 t=d->shape->aux[i];
            cloth.diffuse=(V3){t.x*d->diffuse.x,t.y*d->diffuse.y,t.z*d->diffuse.z};
            p->rgb=lighting(&cloth,n,eye);
        }else p->rgb=lighting(d,n,eye);
    }
}
static void triangle(View *v,Point *a,Point *b,Point *c,Body *m,Draw *d,uint alpha){
    if(maxf(a->x,maxf(b->x,c->x))<0.f||minf(a->x,minf(b->x,c->x))>=v->width)return;
    int two=m->two;
    float bx=b->x-a->x,cx=c->x-a->x,by=b->y-a->y,cy=c->y-a->y;
    float det=bx*cy-cx*by;
    if((!two&&det>=0)||__builtin_fabsf(det)<.002f)return;
    if(a->y>b->y){Point *t=a;a=b;b=t;}
    if(b->y>c->y){Point *t=b;b=c;c=t;}
    if(a->y>b->y){Point *t=a;a=b;b=t;}
    int top=(int)maxf(0,__builtin_ceilf(a->y));
    int end=(int)minf(v->height,__builtin_ceilf(c->y));
    if(top>=end)return;
    float u=1.f/(c->y-a->y),sx=(c->x-a->x)*u;
    float dx=b->x-a->x-(b->y-a->y)*sx;
    if(__builtin_fabsf(dx)<.00001f)return;
    float inv=1.f/dx,t=(b->y-a->y)*u;
    float dz=(b->z-a->z-(c->z-a->z)*t)*inv;
    // Defer lighting until this triangle covers a visible sample. Most
    // gear teeth and fasteners are smaller than one pixel at bike scale.
    V3 dc={0},dv={0},start={0};
    int shaded=0;
    float vz=(c->z-a->z)*u;
    for(int half=0;half<2;half++){
        Point *q=half?b:a,*r=half?c:b;
        int stop=half?end:(int)minf(end,__builtin_ceilf(b->y));
        if(top>=stop)continue;
        float mx=(r->x-q->x)/(r->y-q->y);
        for(;top<stop;top++){
            float y=top-a->y;
            float left=a->x+y*sx,right=q->x+(top-q->y)*mx;
            int begin=(int)maxf(0,__builtin_ceilf(minf(left,right)));
            int last=(int)minf(v->width,__builtin_ceilf(maxf(left,right)));
            if(begin>=last)continue;
            int row=top*v->width;
            float z=a->z+vz*y+dz*(begin-left);
            while(begin<last && !(d->flags&512) && z<=v->depth[row+begin]){begin++;z+=dz;}
            if(begin>=last)continue;
            if(!shaded){
                shade(v,m,d,a);start=a->rgb;
                if(__builtin_fabsf(det)>3.f||d->texture||d->flags&32){
                    shade(v,m,d,b);shade(v,m,d,c);
                    dc=change(start,b->rgb,c->rgb,inv,-t*inv);
                    dv=mul(sub(c->rgb,start),u);
                }
                shaded=1;
            }
            V3 rgb=add(add(start,mul(dv,y)),mul(dc,begin-left));
            for(int i=row+begin;i<row+last;i++,z+=dz,rgb=add(rgb,dc)){
                if(z<=v->depth[i]&&!(d->flags&512))continue;
                if(d->flags&32){
                    float w=1.f/z;
                    uint u=(uint)(int)(rgb.x*w),q=(uint)(int)(rgb.y*w);
                    uint ink=v->land->asphalt[(u&1023u)+((q&255u)<<10)];
                    // The asphalt repeats. The measured braking line does not.
                    if(v->land->kind>=2.f){
                        float x=rgb.x*w*.015625f,y=(rgb.y*w-128.f)*.0171875f;
                        float side=__builtin_fabsf(y);
                        if(v->land->kind==3.f&&side<1.96f){
                            if(__builtin_fabsf(x-3.5f)<.2f&&side<1.7f)
                                ink=((int)__builtin_floorf(5.f*y)+(x>=3.5f))&1?0xffcde5efu:0xff3e3d38u;
                            if(__builtin_fabsf(x-3.16f)<.046f)ink=0xff3f6bf6u;
                            if((side>1.38f&&wrap(x+.024f,1.f)<.048f)||
                               (side>1.06f&&wrap(x+.035f,5.f)<.07f))ink=0xffcde5efu;
                        }else if(v->land->kind==2.f&&side<1.795f){
                            float a=wrap(x-4.8f+1.8f,3.6f)-2.16f;
                            if(rgb.z*w>.00008f){
                                float cell=__builtin_fabsf(wrap(y+.45f,.9f)-.45f);
                                ink=(__builtin_fabsf(a+.68f*cell-.15f)<.087f&&__builtin_fabsf(a)<.29f)||
                                    side>1.68f?0xff7dbce1u:0xff474135u;
                            }
                            if(x>3.55f&&__builtin_fabsf(a+.55f)<.025f)ink=0xff5386ddu;
                        }
                    }
                    v->pixels[i]=ink;v->depth[i]=z;
                }else if(d->texture){
                    uint *tex=d->texture,w=tex[0],h=tex[1];
                    uint col=(uint)(rgb.x*w/z),row=(uint)(rgb.y*h/z);
                    if(col>=w||row>=h)continue;
                    uint ink=tex[2+col+row*w];
                    if(ink>>24){
                        v->pixels[i]=mix(v->pixels[i],ink,((ink>>24)*alpha+127)/255);
                        if(!(d->flags&16))v->depth[i]=z;
                    }
                }else if(alpha<255)v->pixels[i]=mix(v->pixels[i],color(rgb),alpha);
                else{v->depth[i]=z;v->pixels[i]=color(rgb);}
            }
        }
    }
}
static inline Point *vertex(View *v,Body *m,Draw *a,uint i){
    Point *p=v->cache+i;
    if(p->stamp==v->tick)return p;
    p->stamp=v->tick;v->vertices++;
    V3 position=a->shape->pos[i];
    V3 q;
    if(a->flags&96){
        V3 world=apply(&m->pos,position);
        float diff=world.x-v->land->axle,d=__builtin_fabsf(diff);
        if(d>4.f){
            float far=d-4.f;
            world.y-=(diff>0?far:-far)*far/(5.f+far)*(m->pos.x.y/m->pos.x.x);
            if(d>7.f)world.z+=.00123f*(d-7.f)*(d-7.f)*v->land->phase;
        }
        q=apply(&m->project,world);
        if(a->flags&128&&position.z*v->camera.z>0&&__builtin_fabsf(v->camera.z)>5.52f)q.z=-1;
    }else{
        if(a->flags&256)position.y=position.y*(1-.73f*v->land->cape)-v->land->cape*4.4f;
        q=apply(&m->project,position);
    }
    if(q.z<v->near){
        // Behind the eye we must retain homogeneous coordinates. The sign
        // of z distinguishes these points from the reciprocal-depth cache.
        p->x=q.x;p->y=q.y;p->z=q.z-v->near;
    }else{
        p->z=1.f/q.z;p->x=q.x*p->z-.5f;p->y=q.y*p->z-.5f;
    }
    if(v->focal<0)p->z=maxf(.00001f,m->bias+dot(m->depth,position));
    return p;
}
// Clip only triangles crossing the near plane. Preserve interpolated
// colour and perspective-correct texture coordinates at each new vertex.
static Point meet(View *v,Body *m,Draw *d,Point *in,Point *out){
    float za=1.f/in->z,zb=out->z+v->near;
    float u=(za-v->near)/(za-zb),z=1.f/v->near;
    shade(v,m,d,in);
    float saved=out->z;
    out->z=1.f;shade(v,m,d,out);out->z=saved;
    V3 rgb=(d->texture||d->flags&32)?
        mul(blend(mul(in->rgb,za),out->rgb,u),z):blend(in->rgb,out->rgb,u);
    return (Point){((in->x+.5f)*za*(1.f-u)+out->x*u)*z-.5f,
                   ((in->y+.5f)*za*(1.f-u)+out->y*u)*z-.5f,z,rgb,v->tick,v->tick};
}
static void clip(View *v,Point *a,Point *b,Point *c,Body *m,Draw *d,uint alpha){
    if(a->z<0&&b->z<0&&c->z<0)return;
    // Deliberately hidden foreground vegetation is not a near-plane crossing.
    if(d->flags&128)return;
    Point *list[]={a,b,c,a},*poly[4],edges[2];
    int j=0,k=0;
    for(int i=0;i<3;i++){
        Point *p=list[i],*q=list[i+1];
        if(p->z>0)poly[j++]=p;
        if((p->z<0)!=(q->z<0)){
            edges[k]=p->z>0?meet(v,m,d,p,q):meet(v,m,d,q,p);
            poly[j++]=&edges[k++];
        }
    }
    if(j>=3)triangle(v,poly[0],poly[1],poly[2],m,d,alpha);
    if(j==4)triangle(v,poly[0],poly[2],poly[3],m,d,alpha);
}
static inline V3 abs3(V3 a){return (V3){__builtin_fabsf(a.x),__builtin_fabsf(a.y),__builtin_fabsf(a.z)};}
static inline float radius(Xf *m,V3 size){
    return __builtin_sqrtf(dot(m->x,m->x)*size.x*size.x+dot(m->y,m->y)*size.y*size.y+dot(m->z,m->z)*size.z*size.z);
}

// Thin tension members need fractional pixel coverage. The two endpoints
// and the radius come from the fitted, individually adjustable spoke mesh.
static void segment(View *v,V3 a,V3 b,float radius,uint ink){
    if(a.z<v->near&&b.z<v->near)return;
    if(a.z<v->near)a=blend(a,b,(v->near-a.z)/(b.z-a.z));
    if(b.z<v->near)b=blend(b,a,(v->near-b.z)/(a.z-b.z));
    float z0=1.f/a.z,z1=1.f/b.z;
    float x0=a.x*z0-.5f,y0=a.y*z0-.5f,x1=b.x*z1-.5f,y1=b.y*z1-.5f;
    int flip=__builtin_fabsf(y1-y0)>__builtin_fabsf(x1-x0);
    if(flip){float t=x0;x0=y0;y0=t;t=x1;x1=y1;y1=t;}
    if(x0>x1){float t=x0;x0=x1;x1=t;t=y0;y0=y1;y1=t;t=z0;z0=z1;z1=t;}
    if(x1-x0<.05f)return;
    float dx=1.f/(x1-x0),slope=(y1-y0)*dx,step=(z1-z0)*dx;
    int end=(int)minf(flip?v->height:v->width,__builtin_ceilf(x1));
    float width=radius*__builtin_sqrtf(1+slope*slope);
    for(int x=(int)maxf(0,__builtin_ceilf(x0));x<end;x++){
        float z=z0+(x-x0)*step;
        float y=y0+(x-x0)*slope,r=maxf(.37f,width*z);
        for(int j=(int)__builtin_floorf(y-r+.5f);j<=(int)__builtin_floorf(y+r+.5f);j++){
            if(j<0||j>=(flip?v->width:v->height))continue;
            int i=flip?j+x*v->width:x+j*v->width;
            if(v->depth[i]>z)continue;
            float cover=minf(j+.5f,y+r)-maxf(j-.5f,y-r);
            if(cover<=0)continue;
            v->pixels[i]=mix(v->pixels[i],ink,(uint)(minf(1.f,cover)*255.f));
            if(cover>.43f)v->depth[i]=z;
        }
    }
}
// A grove is a single GPU draw but can span the entire scene
// at speed. On a software driver bound groups of adjacent triangles
// once and cull them against each worker's own four clip planes. No trees,
// lane markers or vegetation are replaced with flat background images.
enum { RANGE = 96 };
API(ranges) uint ranges(Shape *s,V3 *out){
    uint n=0;
    for(uint first=0;first<s->n;first+=RANGE){
        if(out){
            uint count=first+RANGE<s->n?first+RANGE:s->n;
            V3 lo=s->pos[s->full[first]],hi=lo;
            for(uint j=first+1;j<count;j++){
                V3 p=s->pos[s->full[j]];
                lo=(V3){minf(lo.x,p.x),minf(lo.y,p.y),minf(lo.z,p.z)};
                hi=(V3){maxf(hi.x,p.x),maxf(hi.y,p.y),maxf(hi.z,p.z)};
            }
            out[n]=mul(add(lo,hi),.5f);
            out[n+1]=mul(sub(hi,lo),.5f);
        }
        n+=2;
    }
    return 3*n;
}
static inline float gradeAt(float x){
    float far=maxf(0,__builtin_fabsf(x)-4.f);
    return (x>0?far:-far)*far/(5.f+far);
}
static inline float curveAt(float x){
    float far=maxf(0,__builtin_fabsf(x)-7.f);
    return .00123f*far*far;
}
static inline int outside(View *v,V3 p,V3 r,Xf *m){
    V3 centre=apply(m,p);
    V3 rx={m->x.x,m->y.x,m->z.x};
    V3 ry={m->x.y,m->y.y,m->z.y};
    V3 rz={m->x.z,m->y.z,m->z.z};
    return centre.x+dot(abs3(rx),r)<0||centre.y+dot(abs3(ry),r)<0||
        centre.z+dot(abs3(rz),r)<v->near||
        v->width*centre.z-centre.x+dot(abs3(sub(mul(rz,v->width),rx)),r)<0||
        v->height*centre.z-centre.y+dot(abs3(sub(mul(rz,v->height),ry)),r)<0;
}
static inline int hidden(View *v,Body *m,Draw *a,uint index){
    V3 p=a->shape->aux[index],r=a->shape->aux[index+1];
    if((a->flags&128)&&__builtin_fabsf(v->camera.z)>5.52f&&
        (v->camera.z>0?p.z-r.z>0:p.z+r.z<0))return 1;
    V3 c=apply(&m->pos,p);
    V3 e=add(mul(abs3(m->pos.x),r.x),add(mul(abs3(m->pos.y),r.y),mul(abs3(m->pos.z),r.z)));
    // Bound the entire nonlinear grade and bend, not just the endpoints
    // of the undeformed mesh. The lateral bend has its minimum at zero.
    float x=c.x-v->land->axle,slope=m->pos.x.y/m->pos.x.x;
    float low=gradeAt(x-e.x)*slope,high=gradeAt(x+e.x)*slope;
    c.y-=(low+high)*.5f;e.y+=__builtin_fabsf(high-low)*.5f;
    low=curveAt(maxf(0,__builtin_fabsf(x)-e.x))*v->land->phase;
    high=curveAt(__builtin_fabsf(x)+e.x)*v->land->phase;
    c.z+=(low+high)*.5f;e.z+=__builtin_fabsf(high-low)*.5f;
    return outside(v,c,e,&m->project);
}
static inline void range(View *v,Body *m,Draw *a,uint *idx,int j,int n,uint alpha){
    v->triangles+=(n-j)/3;
    for(;j+2<n;j+=3){
        Point *p=vertex(v,m,a,idx[j]),*q=vertex(v,m,a,idx[j+1]),*r=vertex(v,m,a,idx[j+2]);
        if(p->z<0||q->z<0||r->z<0){clip(v,p,q,r,m,a,alpha);continue;}
        triangle(v,p,q,r,m,a,alpha);
    }
}
static void object(View *v,Draw *a,Xf proj){
    Shape *s=a->shape;
    Body m;
    m.pos=axes(&a->model);
    // Transform a local bounding box once and reject it on a clip plane
    // before fetching its vertices. The same test works for tiled views.
    Xf axes={proj.x,proj.y,proj.z,{0,0,0}};
    m.project.x=apply(&axes,m.pos.x);
    m.project.y=apply(&axes,m.pos.y);
    m.project.z=apply(&axes,m.pos.z);
    m.project.w=apply(&proj,m.pos.w);
    V3 centre=apply(&m.project,s->centre);
    V3 rx={m.project.x.x,m.project.y.x,m.project.z.x};
    V3 ry={m.project.x.y,m.project.y.y,m.project.z.y};
    V3 rz={m.project.x.z,m.project.y.z,m.project.z.z};
    if(!(a->flags&96)&&(centre.x+dot(abs3(rx),s->extent)<0||centre.y+dot(abs3(ry),s->extent)<0||
       v->width*centre.z-centre.x+dot(abs3(sub(mul(rz,v->width),rx)),s->extent)<0||
       v->height*centre.z-centre.y+dot(abs3(sub(mul(rz,v->height),ry)),s->extent)<0))return;
    float reach=radius(&m.pos,s->extent),scale=__builtin_fabsf(v->focal);
    if(v->focal<0){
        // Workshop jigs use an orthographic projection. Their screen w is
        // one, so keep a distinct, linear depth for the visibility test.
        float *p=v->proj.e;
        V3 z=mul((V3){p[2],p[6],p[10]},-.499f);
        m.bias=.5f-.499f*p[14]+dot(z,m.pos.w);
        m.depth=(V3){dot(z,m.pos.x),dot(z,m.pos.y),dot(z,m.pos.z)};
        reach=0;
    }
    if(centre.z+reach<v->near)return;
    float x=scale*reach+v->width*reach,y=scale*reach+v->height*reach;
    if(centre.x< -x||centre.x>v->width*centre.z+x||centre.y< -y||centre.y>v->height*centre.z+y)return;
    if(a->flags&96)m.project=proj;
    if(a->flags&1024){
        int end=minf(s->n,s->skip+s->count);
        for(int i=s->skip;i<end-1;i+=(a->flags&2048?2:1)){
            V3 p=apply(&m.project,s->pos[s->full[i]]),q=apply(&m.project,s->pos[s->full[i+1]]);
            segment(v,p,q,maxf(.0001f,(p.z+q.z)*.29f),color(a->diffuse));
        }
        return;
    }
    if((a->flags&8)&&v->focal>0){
        float radius=scale*__builtin_sqrtf(dot(m.pos.x,m.pos.x));
        if(radius<centre.z*1.6f){
            V3 a0=apply(&proj,apply(&m.pos,(V3){0,-.5f,0}));
            V3 a1=apply(&proj,apply(&m.pos,(V3){0,.5f,0}));
            segment(v,a0,a1,radius,color(lighting(a,(V3){0,.57f,.82f},unit(sub(v->camera,m.pos.w)))));
            v->visible++;
            return;
        }
    }
    int light=s->m&&s->error*scale<=v->limit*maxf(.001f,centre.z-reach*.7f);
    int n=light?s->m:(int)minf(s->n,s->skip+s->count);
    uint *idx=light?s->lod:s->full;
    m.normal.x=cross(m.pos.y,m.pos.z);
    m.normal.y=cross(m.pos.z,m.pos.x);
    m.normal.z=cross(m.pos.x,m.pos.y);
    m.normal.w=(V3){0,0,0};
    m.two=(a->flags&1)||dot(m.normal.x,m.pos.x)<0;
    v->visible++;
    uint alpha=(uint)(a->opacity*255);
    if((a->flags&64)&&s->aux){
        for(int j=0,k=0;j<n;j+=RANGE,k+=2)
            if(!hidden(v,&m,a,k))range(v,&m,a,idx,j,j+RANGE<n?j+RANGE:n,alpha);
    }else range(v,&m,a,idx,light?0:s->skip,n,alpha);
}
API(sequence) void sequence(uint *p,uint n){for(uint i=0;i<n;i++)p[i]=i;}
API(draw) void draw(View *v,Draw *list,uint count){
    uint n=v->width*v->height;
    if(v->land)horizon(v);
    else{__builtin_memset(v->depth,0,n*4);__builtin_memset(v->pixels,0,n*4);}
    v->triangles=v->vertices=v->visible=0;
    Xf projection=project(&v->proj,v->width,v->height);
    for(int translucent=0;translucent<=1;translucent++){
        for(uint i=0;i<count;i++){
            if(!!(list[i].flags&16)!=translucent)continue;
            v->tick++;object(v,&list[i],projection);
        }
    }
}
