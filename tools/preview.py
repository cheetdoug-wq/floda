import bpy,math,sys,numpy as np
from mathutils import Vector
from PIL import Image
import importlib
modname,names,views=sys.argv[1],sys.argv[2],eval(sys.argv[3])  # views: list of (cam xyz, target xyz, ortho or None)
import bl; bl.bake_ao=lambda *a,**k:None
m=importlib.import_module(modname)
if hasattr(m,'O') is False and hasattr(m,'P'): m=m.P; sc=bpy.context.scene
objs=m.O if names=='*' else m.PV[names]
for o in bpy.data.objects: o.hide_render=o not in objs or o.name=='mask'
mt=bpy.data.materials.new('pv');mt.use_nodes=True;nt=mt.node_tree;b=nt.nodes['Principled BSDF']
for n,s in(('col','Base Color'),('rm','Roughness')):
    a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name=n
    if n=='col': nt.links.new(a.outputs['Color'],b.inputs[s])
    else:
        x=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(a.outputs['Color'],x.inputs[0]);nt.links.new(x.outputs[0],b.inputs['Roughness']);nt.links.new(x.outputs[1],b.inputs['Metallic'])
S=np.array(bl.SPECS)
for o in objs:
    me=o.data;sp=np.zeros(len(me.polygons),np.int32);me.attributes['spec'].data.foreach_get('value',sp)
    for n,c in(('col',S[sp][:,:3]),('rm',np.stack([S[sp][:,3],S[sp][:,4],S[sp][:,4]*0],1))):
        a=me.attributes.new(n,'FLOAT_COLOR','FACE') if False else me.attributes.new(n,'FLOAT_VECTOR','FACE');a.data.foreach_set('vector',c.astype(np.float32).ravel())
    me.materials.clear();me.materials.append(mt)
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False;sc.view_settings.view_transform='Standard'
w=sc.world or bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.68,.9,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));l.data.energy=3;l.rotation_euler=(.7,.3,.6);sc.collection.objects.link(l)
R=int(sys.argv[4]) if len(sys.argv)>4 else 560;sc.render.resolution_x=int(R*1.35);sc.render.resolution_y=R
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam;ims=[]
for i,(p,t,ortho) in enumerate(views):
    cam.location=p;cam.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO' if ortho else 'PERSP'
    if ortho:cam.data.ortho_scale=ortho
    cam.data.lens=40;sc.render.filepath=bl.OUT+f'/_pv{i}.png';bpy.ops.render.render(write_still=True);ims.append(Image.open(sc.render.filepath).convert('RGB'))
W,H=ims[0].size;c=2;o=Image.new('RGB',(W*c,H*((len(ims)+1)//c)))
for i,im in enumerate(ims):o.paste(im,(i%c*W,i//c*H))
o.save(bl.OUT+'/_pv.png')
