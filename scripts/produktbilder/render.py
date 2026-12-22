import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix
import mathutils.noise as mn
which=sys.argv[1]; S=int(sys.argv[2]) if len(sys.argv)>2 else 900; SPP=int(sys.argv[3]) if len(sys.argv)>3 else 96
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
def mat(name,c,metal=0,rough=.5,emit=0,trans=0,bump=None,coat=0,sheen=0,alpha=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes.get('Principled BSDF')
    def s(k,v):
        if k in b.inputs: b.inputs[k].default_value=v
    s('Base Color',(*[ (x/255)**2.2 for x in c],1)); s('Metallic',metal); s('Roughness',rough); s('Coat Weight',coat); s('Sheen Weight',sheen); s('Transmission Weight',trans)
    if emit: s('Emission Color',(1,.97,.9,1)); s('Emission Strength',emit)
    if bump:
        kind,scale,st=bump
        t=nt.nodes.new('ShaderNodeTexNoise' if kind=='noise' else 'ShaderNodeTexWave' if kind=='wave' else 'ShaderNodeTexVoronoi')
        t.inputs['Scale'].default_value=scale
        co=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(co.outputs['Object'],t.inputs['Vector'])
        bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=st; bp.inputs['Distance'].default_value=.01
        nt.links.new(t.outputs[1 if kind=='noise' and False else 0] if kind!='vor' else t.outputs['Distance'],bp.inputs['Height']); nt.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
def wood(name):
    m=mat(name,(190,150,105),0,.45); nt=m.node_tree; b=nt.nodes.get('Principled BSDF')
    co=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.2,14,14)
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=3; n.inputs['Detail'].default_value=8
    r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(.36,.2,.09,1); r.color_ramp.elements[1].color=(.62,.41,.22,1); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.7
    L=nt.links.new; L(co.outputs['Object'],mp.inputs[0]); L(mp.outputs[0],n.inputs['Vector']); L(n.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Base Color']); return m
def fin(o,m,smooth=True):
    o.data.materials.append(m)
    if smooth and o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
    return o
def box(size,loc,m,bev=.01,rot=(0,0,0),seg=4,sub=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bev: 
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='NONE' if seg>6 else 'ANGLE'
    return fin(o,m)
def cyl(a,b,r,m,r2=None,bev=0,v=48):
    a,b=Vector(a),Vector(b); d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(a+b)/2)
    o=bpy.context.object; o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y')
    if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=4
    fin(o,m)
    e=o.modifiers.new('e','EDGE_SPLIT') if not bev else None
    return o
def tube(pts,r,m,cyclic=False,flat=None):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; s=c.splines.new('NURBS'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_endpoint_u=True; s.order_u=3; s.use_cyclic_u=cyclic; c.bevel_depth=r; c.bevel_resolution=8; c.resolution_u=16; c.use_fill_caps=True
    o=bpy.data.objects.new('t',c); sc.collection.objects.link(o); c.materials.append(m); return o
def lathe(prof,m,loc=(0,0,0),n=96,rot=(0,0,0)):
    V=[];F=[]
    for i in range(n):
        a=2*math.pi*i/n
        for r,z in prof: V.append((r*math.cos(a),r*math.sin(a),z))
    k=len(prof)
    for i in range(n):
        for j in range(k-1): F.append((i*k+j,((i+1)%n)*k+j,((i+1)%n)*k+j+1,i*k+j+1))
    me=bpy.data.meshes.new('l'); me.from_pydata(V,[],F); o=bpy.data.objects.new('l',me); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; fin(o,m); 
    e=o.modifiers.new('e','EDGE_SPLIT'); e.split_angle=math.radians(40); return o
def grid(P,m,cyc=False):
    P=np.asarray(P); a,b,_=P.shape; V=P.reshape(-1,3).tolist(); F=[]
    for i in range(a-1):
        for j in range(b if cyc else b-1): F.append((i*b+j,i*b+(j+1)%b,(i+1)*b+(j+1)%b,(i+1)*b+j))
    me=bpy.data.meshes.new('g'); me.from_pydata(V,[],F); me.validate(); o=bpy.data.objects.new('g',me); sc.collection.objects.link(o); fin(o,m); return o
def relief(poly,m,h=.08,k=.09,N=420,z0=0,wr=.012,ws=5,seed=0,holes=()):
    poly=np.array(poly,float); lo=poly.min(0)-.05; hi=poly.max(0)+.05
    nx=N; ny=int(N*(hi[1]-lo[1])/(hi[0]-lo[0])); X,Y=np.meshgrid(np.linspace(lo[0],hi[0],nx),np.linspace(lo[1],hi[1],ny),indexing='ij')
    def sd(pl):
        d=np.full(X.shape,9.);ins=np.zeros(X.shape,bool)
        for i in range(len(pl)):
            a=pl[i];b=pl[(i+1)%len(pl)]; ab=b-a; t=np.clip(((X-a[0])*ab[0]+(Y-a[1])*ab[1])/(ab@ab+1e-12),0,1)
            d=np.minimum(d,np.hypot(X-a[0]-t*ab[0],Y-a[1]-t*ab[1]))
            c=((a[1]>Y)!=(b[1]>Y)); 
            with np.errstate(divide='ignore',invalid='ignore'): xx=(b[0]-a[0])*(Y-a[1])/(b[1]-a[1]+1e-15)+a[0]
            ins^=c&(X<xx)
        return np.where(ins,d,-d)
    D=sd(poly)
    Z=np.where(D>0,h*np.sqrt(np.clip(1-(1-np.clip(D/k,0,1))**2,0,1)),D*3)
    W=np.zeros(X.shape)
    for i in range(nx):
        for j in range(ny):
            if D[i,j]>-.02: W[i,j]=mn.fractal(Vector((X[i,j]*ws+seed,Y[i,j]*ws*.6,seed)),1,2,3)
    Z=Z+np.where(D>0,W*wr*np.clip(D/.05,0,1),0)+z0
    Z=np.maximum(Z,-.05)
    keep=D>-.03
    o=grid(np.stack([X,Y,Z],-1),m)
    import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); kk=keep.reshape(-1); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not kk[v.index]],context='VERTS'); bm.to_mesh(o.data); bm.free(); return o
def smoothpoly(p,it=3):
    p=[np.array(q,float) for q in p]
    for _ in range(it):
        q=[]
        for i in range(len(p)): a,b=p[i],p[(i+1)%len(p)]; q+= [a*.75+b*.25,a*.25+b*.75]
        p=q
    return p
def area(loc,target,size,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
def cam(loc,target,lens=70):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); sc.camera=o
def studio(sz,c=(226,229,233)):
    m=mat('bg',c,0,.7); n=40; P=[]
    for i in range(n+1):
        t=i/n
        if t<.5: y,z=-6+t*2*9,0
        elif t<.75: a=(t-.5)*4*math.pi/2; y,z=3+1.5*math.sin(a),1.5-1.5*math.cos(a)
        else: y,z=4.5,1.5+(t-.75)*4*6
        P.append([(-9*sz,y*sz,z*sz),(9*sz,y*sz,z*sz)])
    grid(P,m)
    T=(0,0,.4*sz)
    area((-2.6*sz,-2*sz,3*sz),T,2.2*sz,190*sz*sz); area((3*sz,-1.4*sz,2*sz),T,1.8*sz,80*sz*sz); area((0,1.5*sz,3.6*sz),T,2.4*sz,120*sz*sz)
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.85,.9,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.35
def pill(size,loc,m,rot=(0,0,0),n=3.2,cz=0,bend=0):
    # superellipsoid cushion
    A=64;B=128;P=[]
    f=lambda w,e: math.copysign(abs(w)**e,w)
    for i in range(A+1):
        u=-math.pi/2+math.pi*i/A; row=[]
        for j in range(B):
            v=2*math.pi*j/B; x=f(math.cos(u),.35)*f(math.cos(v),.4); y=f(math.cos(u),.35)*f(math.sin(v),.4); z=f(math.sin(u),.8)
            row.append((x*size[0]/2,y*size[1]/2+bend*(x*x),z*size[2]/2+cz*(x*x)))
        P.append(row)
    o=grid(P,m,True); o.location=loc; o.rotation_euler=rot; return o
R=math.radians
black=lambda: mat('blk',(28,30,34),0,.45); chrome=lambda: mat('chr',(225,228,232),1,.16); alu=lambda: mat('alu',(200,204,208),1,.34)
if which=='kontorsstol':
    studio(1.1); k=black(); fab=mat('fab',(44,52,66),0,.95,bump=('noise',260,.5),sheen=.4); c=chrome()
    for i in range(5):
        a=2*math.pi*i/5+.35; d=Vector((math.cos(a),math.sin(a),0)); p=d*.33
        o=cyl((0,0,.12),(p.x,p.y,.085),.032,c,.02); 
        for s in(-1,1):
            q=Vector((-d.y,d.x,0))*.018*s; cyl(p+q+Vector((0,0,.032))-Vector((-d.y,d.x,0))*.011,p+q+Vector((0,0,.032))+Vector((-d.y,d.x,0))*.011,.032,k,bev=.006)
        cyl((p.x,p.y,.03),(p.x,p.y,.09),.009,k)
    cyl((0,0,.09),(0,0,.17),.042,c,bev=.006); cyl((0,0,.12),(0,0,.30),.029,k); cyl((0,0,.28),(0,0,.42),.016,c); box((.22,.26,.045),(0,0,.42),k,.012)
    pill((.52,.5,.095),(0,-.01,.49),fab,cz=.012)
    tube([(0,.14,.42),(0,.26,.42),(0,.32,.5),(0,.305,.72)],.02,k)
    pill((.47,.6,.075),(0,.27,.86),fab,rot=(R(82),0,0),cz=.05)
    box((.2,.02,.3),(0,.315,.8),k,.008,rot=(R(-8),0,0))
    for s in(-1,1):
        tube([(s*.12,.02,.43),(s*.29,.02,.43),(s*.31,.02,.47),(s*.31,.02,.66)],.014,k); pill((.085,.27,.035),(s*.31,0,.68),k)
    cyl((.12,-.05,.42),(.25,-.09,.415),.005,k); box((.05,.02,.008),(.265,-.095,.414),k,.003)
    cam((1.75,-2.5,1.35),(0,.03,.56),78)
elif which=='bomullstroja':
    studio(1); m=mat('cot',(38,58,102),0,.95,bump=('noise',170,.55),sheen=.5); rib=mat('rib',(30,46,84),0,.95,bump=('wave',55,.45),sheen=.12)
    def mir(p): return p+[(-x,y) for x,y in reversed(p)]
    body=mir([(0,.36),(.09,.37),(.13,.4),(.24,.365),(.27,.2),(.262,-.3),(.25,-.36),(0,-.365)])
    for s in(1,-1):
        slv=[(.19,.385),(.27,.35),(.36,.12),(.43,-.2),(.445,-.27),(.35,-.295),(.33,-.22),(.255,.03),(.2,.18)]
        relief([(s*x,y) for x,y in smoothpoly(slv,2)],m,.035,.05,300,0,.02,7,3*s)
        cf=[(.452,-.25),(.452,-.262),(.437,-.345),(.43,-.352),(.352,-.366),(.345,-.36),(.342,-.285),(.345,-.272)]
        relief([(s*x,y) for x,y in smoothpoly(cf,2)],rib,.03,.03,160,0,.004,8,1)
    relief(smoothpoly(body,2),m,.055,.06,460,.004,.02,5,2)
    relief(smoothpoly(mir([(0,-.335),(.245,-.33),(.257,-.335),(.25,-.405),(.24,-.412),(0,-.417)]),2),rib,.05,.035,300,.004,.004,8,1)
    relief(smoothpoly(mir([(0,.4),(.06,.405),(.105,.425),(.125,.405),(.1,.355),(.055,.32),(0,.308)]),2),rib,.066,.022,260,.012,.002,8,1)
    relief(smoothpoly(mir([(0,.4),(.05,.405),(.085,.405),(.07,.365),(.04,.345),(0,.338)]),2),mat('in',(20,30,56),0,.95),.074,.02,200,.012,0,8,1)
    cam((0,-.62,2.75),(0,-.0,0),85)
elif which=='led':
    studio(.55); y=mat('ye',(240,170,20),0,.35,coat=.3); k=black(); g=mat('gl',(255,255,255),0,.4,emit=5); a=mat('hs',(60,64,70),1,.4)
    z=.27; T=R(-8)
    box((.3,.05,.22),(0,0,z),a,.014,rot=(T,0,0)); box((.262,.01,.182),(0,-.027,z-.004),g,.004,rot=(T,0,0))
    for i in range(13): box((.006,.035,.19),(-.12+.02*i,.04,z+.005),a,.001,rot=(T,0,0))
    for s in(-1,1):
        box((.03,.064,.03),(s*.15,0,z+.108),k,.008,rot=(T,0,0)); box((.03,.064,.03),(s*.15,0,z-.108),k,.008,rot=(T,0,0)); cyl((s*.15,0,z),(s*.2,0,z),.02,k,bev=.004)
    tube([(-.18,.0,z),(-.18,.02,.06),(-.18,-.02,.014),(-.18,-.13,.014),(-.12,-.13,.014),(.12,-.13,.014),(.18,-.13,.014),(.18,-.02,.014),(.18,.02,.06),(.18,0,z)],.0105,y)
    tube([(-.18,.0,z),(-.18,.05,.07),(-.18,.12,.014),(-.12,.14,.014),(.12,.14,.014),(.18,.12,.014),(.18,.05,.07),(.18,0,z)],.0105,y)
    tube([(-.18,0,z),(-.18,.03,.42),(-.12,.04,.44),(.12,.04,.44),(.18,.03,.42),(.18,0,z)],.0105,y); tube([(-.075,.04,.44),(.075,.04,.44)],.017,k)
    tube([(.05,.05,.2),(.1,.12,.1),(.22,.16,.007),(.33,.08,.006),(.36,-.08,.006),(.28,-.16,.006)],.0045,k)
    cam((.62,-1.35,.62),(0.02,0,.215),80)
elif which=='stege':
    studio(1.7); a=alu(); k=black(); H=1.55
    def leg(s,back):
        y=(.52 if back else -.38); top=(s*.2,.06 if back else .0,H); bot=(s*(.3),y,.03); A,B=Vector(bot),Vector(top); d=B-A; o=box((.028,.06 if not back else .042,d.length),(A+B)/2,a,.004); o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','X') @ mathutils.Quaternion((0,0,1),R(90)) if False else d.to_track_quat('Z','X'); 
        o.rotation_euler=(math.atan2(-(d.y),d.z),math.atan2(d.x,d.z),0) if False else o.rotation_euler; box((.05,.085,.05),bot,k,.01)
    import mathutils
    for s in(-1,1): leg(s,0); leg(s,1)
    n=5
    for i in range(1,n+1):
        t=i/(n+.35); y=-.38*(1-t); w=.3-.1*t
        o=box((2*w,.095,.03),(0,y+.01,.03+t*(H-.03)),a,.004)
        for q in range(6): box((2*w-.03,.004,.004),(0,y-.03+q*.015+.01,.047+t*(H-.03)),k if q%6==9 else a,0)
    for t in(.25,.75): box((2*(.3-.1*t),.02,.03),(0,.52-.46*t,H*t),a,.003)
    box((.46,.2,.035),(0,.02,H+.01),k,.012)
    tube([(-.2,0,H),(-.2,-.01,H+.32),(-.15,-.01,H+.37),(.15,-.01,H+.37),(.2,-.01,H+.32),(.2,0,H)],.014,a); box((.3,.05,.02),(0,-.01,H+.37),k,.008)
    for s in(-1,1): tube([(s*.262,-.2,.72),(s*.262,.32,.72)],.006,k)
    cam((2.6,-4.6,1.9),(0,.04,.93),80)
elif which=='laptop':
    studio(.6); a=mat('sg',(176,181,188),1,.32); k=mat('key',(24,25,28),0,.5); 
    box((.33,.225,.013),(0,0,.0085),a,.006,seg=6)
    box((.285,.105,.0012),(0,.032,.0152),mat('w',(18,19,22),0,.6),.0004)
    for r in range(6):
        for c in range(14):
            if r==0 and 3<=c<=8: continue
            box((.0172,.0145 if r<5 else .008,.0016),(-.1315+c*.0202,-.012+r*.0172-(.003 if r==5 else 0),.0164),k,.0012,seg=2)
    box((.0172*5+.017,.0145,.0016),(-.0205,-.012,.0164),k,.0012,seg=2)
    box((.115,.066,.0006),(0,-.066,.0151),mat('tp',(165,170,177),1,.25),.0003)
    th=R(-18); P=Vector((0,.112,.016)); up=Vector((0,-math.sin(th),math.cos(th))); c=P+up*.108; n=Vector((0,-math.cos(th),-math.sin(th)))
    box((.33,.006,.216),c,a,.0028,rot=(th,0,0)); box((.322,.0015,.207),c+n*.0029,mat('bz',(8,8,10),0,.15,coat=.5),.0005,rot=(th,0,0))
    sm=mat('scr',(20,50,130),0,.1); nt=sm.node_tree; b=nt.nodes.get('Principled BSDF'); tc=nt.nodes.new('ShaderNodeTexCoord'); g=nt.nodes.new('ShaderNodeTexGradient'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,R(35),0); mp.inputs['Scale'].default_value=(3.2,1,3.2); mp.inputs['Location'].default_value=(.5,0,.1)
    rr=nt.nodes.new('ShaderNodeValToRGB'); rr.color_ramp.elements[0].color=(.01,.04,.16,1); rr.color_ramp.elements[1].color=(.12,.42,.95,1); L=nt.links.new
    L(tc.outputs['Object'],mp.inputs[0]); L(mp.outputs[0],g.inputs[0]); L(g.outputs[0],rr.inputs[0]); L(rr.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1.1
    box((.31,.0006,.192),c+n*.0038+up*.002,sm,0,rot=(th,0,0))
    cyl((-.12,.114,.014),(.12,.114,.014),.0055,k)
    cam((.62,-1.0,.52),(0,.045,.085),85)
elif which=='skrivbord':
    studio(1.5); w=wood('w'); m=mat('st',(42,45,50),.6,.4); k=black()
    box((1.6,.8,.026),(0,0,1.05),w,.005)
    for s in(-1,1):
        box((.075,.7,.03),(s*.6,0,.03),m,.008); box((.08,.055,.5),(s*.6,0,.29),m,.004); box((.07,.046,.5),(s*.6,0,.6),m,.004); box((.06,.037,.4),(s*.6,0,.84),m,.004); box((.06,.62,.03),(s*.6,0,1.02),m,.004)
        for y in(-.31,.31): cyl((s*.6,y,0),(s*.6,y,.02),.028,k)
    box((1.15,.05,.035),(0,.08,1.015),m,.004); box((1.15,.05,.035),(0,-.08,1.015),m,.004)
    box((.13,.06,.022),(.52,-.385,1.026),k,.006); box((.035,.002,.011),(.49,-.4155,1.027),mat('d',(190,220,255),0,.3,emit=2),0)
    for i in range(3): cyl((.525+i*.018,-.4145,1.026),(.525+i*.018,-.417,1.026),.005,alu())
    box((.24,.16,.06),(0,.06,.965),m,.01)
    cam((2.5,-4.1,1.95),(0,0,.56),78)
elif which=='skor':
    studio(.42); L_=mat('le',(92,48,22),0,.33,bump=('noise',90,.12),coat=.35); so=mat('so',(26,22,20),0,.6); ins=mat('ins',(196,150,102),0,.7); la=mat('la',(52,30,18),0,.8); wl=mat('we',(120,74,40),0,.5)
    def shoe(ox,oy,rz,mirr):
        xs=np.linspace(0,1,90); 
        wd=np.interp(xs,[0,.04,.15,.35,.6,.72,.86,.95,.985,1],[.0,.022,.033,.031,.042,.047,.044,.034,.022,.0]); wd=np.convolve(np.pad(wd,4,'edge'),np.ones(9)/9,'valid'); wd[0]=wd[-1]=.001
        ht=np.interp(xs,[0,.03,.2,.33,.48,.6,.75,.9,.97,1],[.045,.075,.072,.078,.086,.066,.047,.04,.034,.012]); ht=np.convolve(np.pad(ht,3,'edge'),np.ones(7)/7,'valid')
        off=.006*np.sin(xs*math.pi)*mirr; Ln=.295; base=.022+.012*np.clip(1-xs/.5,0,1)
        M=Matrix.Translation((ox,oy,0))@Matrix.Rotation(rz,4,'Z'); obs=[]
        P=[]; nn=72
        for i,x in enumerate(xs):
            row=[]
            for j in range(nn):
                a=2*math.pi*j/nn; cy=math.copysign(abs(math.cos(a))**.72,math.cos(a)); sz=math.sin(a); top=ht[i]
                e=.85 if sz>0 else .3; z=math.copysign(abs(sz)**e,sz); nar=1-.3*max(z,0)**2*(1 if x<.6 else .55)
                row.append((x*Ln-.15,cy*wd[i]*nar+off[i],base[i]+ (z*top if z>0 else z*.004)))
            P.append(row)
        obs.append(grid(P,L_,True))
        # sole + welt
        for (sc_,z0,z1,mm,x0,x1) in((1.09,.016,.024,wl,0,1),(1.07,.006,.017,so,.0,1),(1.03,-.0,.03,so,0,.27)):
            idx=[i for i,x in enumerate(xs) if x0<=x<=x1]; pts=[]
            for side in(1,-1):
                for i in(idx if side==1 else idx[::-1]): pts.append(((xs[i]-.5)*Ln*(1.02 if x1==1 else 1)+.5*Ln-.15,side*wd[i]*sc_+off[i]+side*.0015))
            V=[(p[0],p[1],z0+(0 if x1<1 else .0)+( .012*np.clip(1-((p[0]+.15)/Ln)/.5,0,1) if x1==1 else 0)) for p in pts]+[(p[0],p[1],z1+(.012*np.clip(1-((p[0]+.15)/Ln)/.5,0,1) if x1==1 else 0)) for p in pts]; n_=len(pts)
            me=bpy.data.meshes.new('s'); me.from_pydata(V,[],[tuple(range(n_))[::-1],tuple(range(n_,2*n_))]+[(i,(i+1)%n_,(i+1)%n_+n_,i+n_) for i in range(n_)]); o=bpy.data.objects.new('s',me); sc.collection.objects.link(o); fin(o,mm,False); bb=o.modifiers.new('b','BEVEL'); bb.width=.0015; bb.segments=2; bb.limit_method='ANGLE'; obs.append(o)
        # opening
        op=[];
        for r_,dz in((1,.0),(.9,-.004),(.8,-.022),(.0,-.03)):
            row=[]
            for j in range(64):
                a=2*math.pi*j/64; x=.045+.052*math.cos(a)*r_-.115+.0; u=(x+.15)/Ln; i=min(89,max(0,int(u*89))); row.append((x,math.sin(a)*.0215*r_*(1-.18*math.cos(a))+off[i],base[i]+ht[i]*(1.0)+.0012+dz))
            op.append(row)
        # carve: collar ring + dark/tan inside
        o=grid([op[0],op[3]],ins,True); obs.append(o)
        ring=[(p[0],p[1],p[2]+.0005) for p in op[0]]; obs.append(tube(ring[::4],.0028,L_,True))
        # facing + laces
        for q in range(5):
            u=.41+q*.047; i=int(u*89); x=u*Ln-.15; z=base[i]+ht[i]+.002; w_=.016
            for sgn in(-1,1):
                j=min(89,i+3); obs.append(tube([(x,-w_*sgn+off[i],z-.004),(x+.003,0+off[i],z+.0015),((xs[j])*Ln-.15,w_*sgn+off[i],base[j]+ht[j]-.002)],.0016,la))
        i=int(.40*89); x=.40*Ln-.15; z=base[i]+ht[i]+.004
        for sgn in(-1,1): obs.append(tube([(x,off[i],z),(x-.006,sgn*.018+off[i],z+.007),(x+.012,sgn*.034+off[i],z-.004),(x+.016,sgn*.02+off[i],z-.001),(x,off[i],z)],.0015,la)); obs.append(tube([(x,off[i],z),(x+.02,sgn*.014+off[i],z),(x+.04,sgn*.036,z-.022)],.0015,la))
        for o in obs: o.matrix_world=M@o.matrix_world
    shoe(-.01,-.035,R(-28),1); shoe(.025,.085,R(-20),-1)
    cam((.42,-.95,.5),(.0,.02,.04),88)
elif which=='flaska':
    studio(.5); s=mat('ss',(205,208,212),1,.24); nt=s.node_tree; b=nt.nodes.get('Principled BSDF'); b.inputs['Anisotropic'].default_value=.6; k=mat('lid',(30,32,36),0,.4)
    lathe([(0,0),(.033,0),(.0355,.003),(.0365,.008),(.0365,.17),(.0355,.18),(.031,.193),(.0255,.203),(.0245,.208),(.0245,.212)],s)
    lathe([(.0365,.006),(.0372,.0065),(.0372,.012),(.0365,.0125)],mat('bs',(60,64,70),0,.6))
    lathe([(.025,.21),(.0268,.2115),(.0268,.2415),(.0255,.245),(.0,.2455)],k)
    for i in range(36):
        a=2*math.pi*i/36; cyl((.0268*math.cos(a),.0268*math.sin(a),.214),(.0268*math.cos(a),.0268*math.sin(a),.239),.0009,k,v=8)
    tube([(-.018,0,.243),(-.019,0,.262),(-.01,0,.27),(.01,0,.27),(.019,0,.262),(.018,0,.243)],.0038,k)
    cam((.3,-.95,.36),(0,0,.134),100)
elif which=='horlurar':
    studio(.45); k=mat('hk',(34,36,41),0,.42); p=mat('pad',(22,23,26),0,.7,bump=('noise',200,.15)); a=alu(); 
    root=[]
    n=60; P=[]
    for i in range(n+1):
        t=R(-8)+R(196)*i/n; r=.088
        row=[]
        for j in range(24):
            q=2*math.pi*j/24; x_=math.copysign(abs(math.cos(q))**.5,math.cos(q))*.015; y_=math.sin(q)*(.0045+.004*max(0,math.sin(t))); rr=r+y_
            row.append((rr*math.cos(t),x_,rr*math.sin(t)*1.06+.115))
        P.append(row)
    root.append(grid(P,k,True))
    for s in(-1,1):
        root.append(box((.004,.014,.05),(s*.0885,0,.088),a,.0015))
        def cupz(prof,m,sx): 
            o=lathe(prof,m,(sx*.0,0,0)); o.scale=(1.0,1.22,1); o.rotation_euler=(0,R(90)*s,0); 
            o.rotation_euler=(0,R(90)*s,0); o.location=(s*.058,0,.052); o.scale=(1.2,.95,1); root.append(o)
        cupz([(0,.036),(.028,.0355),(.034,.033),(.0372,.028),(.038,.02),(.038,.008),(.0365,.006)],k,s)
        cupz([(.0365,.0085),(.0385,.008),(.0385,.005),(.0365,.0045)],a,s)
        cupz([(.017,.004),(.018,-.008),(.023,-.0125),(.030,-.0125),(.0365,-.008),(.038,.0),(.0365,.006)],p,s)
        cupz([(0,.002),(.018,.002)],mat('msh',(12,12,14),0,.9),s)
    M=Matrix.Translation((0,0,-.0065))@Matrix.Rotation(R(38),4,'Z')
    for o in root: o.matrix_world=M@o.matrix_basis
    cam((.05,-1.0,.36),(0,0,.106),95)
elif which=='handskar':
    studio(.6); kn=mat('kn',(214,217,222),0,.95,bump=('wave',150,.8),sheen=.4); dip=mat('dip',(34,37,43),0,.55,bump=('noise',230,.35)); cu=mat('cu',(34,70,160),0,.95,bump=('wave',110,.5),sheen=.1)
    H=[(-.045,-.11),(-.052,-.03),(-.055,.02),(-.057,.07),(-.054,.095),(-.044,.098),(-.036,.09),(-.034,.045),(-.031,.045),(-.032,.1),(-.028,.122),(-.017,.125),(-.009,.118),(-.0085,.05),(-.0055,.05),(-.004,.112),(0,.132),(.011,.133),(.018,.122),(.0165,.05),(.0195,.048),(.026,.1),(.032,.114),(.043,.112),(.048,.1),(.043,.045),(.045,.02),(.056,.03),(.075,.05),(.088,.055),(.094,.045),(.088,.028),(.065,-.01),(.05,-.04),(.044,-.11)]
    def glove(tx,ty,rz,mir,palm):
        T=lambda P:[ (tx+math.cos(rz)*(mir*x)-math.sin(rz)*y, ty+math.sin(rz)*(mir*x)+math.cos(rz)*y) for x,y in P]
        S_=smoothpoly(H,2)
        relief(T(S_),dip if palm else kn,.016,.013,520,0 if not palm else .0,.003,30,tx*9)
        if palm: relief(T(smoothpoly([(-.053,-.115),(-.056,-.03),(-.02,-.045),(.02,-.045),(.056,-.035),(.052,-.115)],2)),kn,.0185,.012,300,0,.002,30,2)
        else: 
            pass
        relief(T(smoothpoly([(-.044,-.1),(-.05,-.106),(-.047,-.165),(-.043,-.172),(.042,-.172),(.047,-.165),(.05,-.106),(.044,-.1)],2)),cu,.0195,.012,260,0,.001,30,2)
    glove(-.085,.015,R(9),-1,True); glove(.09,-.0,R(-10),-1,False)
    cam((0,-.32,1.02),(0,-.018,0),82)
import mathutils
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
sc.render.resolution_x=sc.render.resolution_y=S; sc.view_settings.view_transform='AgX'; 
try: sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e: print(e)
sc.view_settings.exposure=.35 if which in() else .15
sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=88; sc.render.filepath=f'{sys.argv[4] if len(sys.argv)>4 else '.'}/{which}.jpg'
bpy.ops.render.render(write_still=True)
