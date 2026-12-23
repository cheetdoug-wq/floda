"""contact sheet: every prop in one row grid, single render"""
import sys,bl
bl.bake_ao=lambda *a,**k:None
import props as P, bpy
from mathutils import Vector
names=[n for n in P.PV];x=0;objs=[]
pos={'dock':(0,0),'pier':(5,0),'boathouse':(13,0),'cabin':(25,0),'tower':(35,0),'ruins':(0,-22),'columns':(14,-22),'ramp':(26,-20),'buoy':(6,-32),'crate':(9,-33),'barrel':(11,-33),'sign':(13,-33),'tent':(17,-33),'campfire':(22,-33),'fuel':(25,-34)}
for n,o in P.PV.items(): o[0].location=(*pos[n],0);objs+=o
P.O=objs
