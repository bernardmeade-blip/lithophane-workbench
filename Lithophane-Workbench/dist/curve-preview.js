"use strict";
// The interactive mesh uses the exporter's faces at a display resolution.
function makeScene(m, rgba, tone) {
  const ids=new Map(), points=[], triangles=[];
  const flat=m.shape==="flat";
  function vertex(p){
    let index=ids.get(p);
    if(index!==undefined)return index;
    const [x,y,z]=p;
    const position=flat?[x-m.width/2,-z,y-m.height/2]:[x,y,z-m.totalHeight/2];
    const thickness=m.shape==="ornament"?Math.hypot(x,y,z-m.radius*Math.cos(m.start))-m.radius:
      m.shape==="box"?Math.max(Math.abs(x)-m.size/2,Math.abs(y)-m.caps.boxDepth/2):flat?z:Math.hypot(x,y)-m.radius;
    position.push(Math.exp(-.74*Math.max(0,thickness-.65)));
    index=points.length;points.push(position);ids.set(p,index);
    return index;
  }
  PanelMesh.visitFaces(m,rgba,tone,(a,b,c,photo=false)=>{
    const i=vertex(a),j=vertex(b),k=vertex(c);
    const p=points[i],q=points[j],r=points[k];
    const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2];
    const vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,mag=Math.hypot(nx,ny,nz);
    triangles.push([i,j,k,nx/mag,ny/mag,nz/mag,photo]);
  });
  return {points,triangles,span:flat?Math.max(m.width,m.height,m.thick):Math.max(2*(m.radius+m.thick),(m.caps.boxDepth&&m.shape==="box"?m.caps.boxDepth+2*m.thick:0),m.totalHeight),
    lampScale:flat?Math.max(m.width,m.height)/2:m.radius,height:m.totalHeight};
}

function cameraAxes(yaw,tilt){
  const a=yaw*Math.PI/180,b=tilt*Math.PI/180;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  return {right:[ca,sa,0],up:[-sa*sb,ca*sb,cb],eye:[sa*cb,-ca*cb,sb]};
}
function paintScene(ctx,scene,settings){
  const {width:w,height:h}=ctx.canvas;
  const {points,triangles,span,lampScale}=scene;
  const {right,up,eye}=cameraAxes(settings.yaw,settings.tilt);
  const pixelScale=.82*Math.min(w,h)/span*settings.zoom/100;
  const lamp=[settings.lightX*lampScale/100,settings.lightY*lampScale/100,settings.lightZ*scene.height/200];
  const dot=(p,v)=>p[0]*v[0]+p[1]*v[1]+p[2]*v[2];
  const project=p=>[w/2+pixelScale*dot(p,right),h/2-pixelScale*dot(p,up),dot(p,eye)];
  const projected=points.map(p=>{
    const q=project(p),x=lamp[0]-p[0],y=lamp[1]-p[1],z=lamp[2]-p[2];
    const distance=Math.max(.001,Math.hypot(x,y,z));
    const power=1/(.7+.42*(distance/lampScale)**2);
    q.push(Math.min(253,16+240*p[3]*Math.min(1.35,power)),x/distance,y/distance,z/distance,Math.min(1.3,power));
    return q;
  });
  const frame=ctx.createImageData(w,h),pixels=frame.data;
  const depth=new Float32Array(w*h);depth.fill(-Infinity);
  for(const [i,j,k,nx,ny,nz,photo] of triangles){
    if(nx*eye[0]+ny*eye[1]+nz*eye[2]<=0)continue;
    const a=projected[i],b=projected[j],c=projected[k];
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1];
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-7)continue;
    const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
    const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
    const transmitted=photo&&settings.mode==="backlit";
    const mesh=settings.mode==="mesh",area=Math.abs(det);
    const hu=area/Math.hypot(ex,ey),hv=area/Math.hypot(dx,dy),hw=area/Math.hypot(dx-ex,dy-ey);
    function shade(p){
      if(transmitted)return p[3];
      const diffuse=Math.max(0,nx*p[4]+ny*p[5]+nz*p[6]);
      const fill=.16*Math.max(0,nx*-.30+ny*-.68+nz*.65);
      return Math.min(252,255*(.24+fill+.68*diffuse*p[7]));
    }
    const va=shade(a),vb=shade(b)-va,vc=shade(c)-va;
    for(let y=y0;y<=y1;y++){
      const sy=y+.5-a[1],sx=x0+.5-a[0];
      let u=(sx*ey-sy*ex)/det,v=(dx*sy-dy*sx)/det;
      for(let x=x0;x<=x1;x++,u+=ey/det,v-=dy/det){
        if(u<-.000001||v<-.000001||u+v>1.000001)continue;
        const at=y*w+x,z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
        if(z<=depth[at])continue;
        depth[at]=z;
        let l=va+u*vb+v*vc;
        if(mesh){const edge=Math.min(u*hu,v*hv,(1-u-v)*hw);l=(165+0.25*l)*Math.max(.24,Math.min(1,edge+.15));}
        const pixel=4*at;
        pixels[pixel]=l;pixels[pixel+1]=l*(transmitted?.93:.97);
        pixels[pixel+2]=l*(transmitted?.79:.9);pixels[pixel+3]=255;
      }
    }
  }
  ctx.putImageData(frame,0,0);
  if(settings.markLight){
    const [x,y]=project(lamp);
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.strokeStyle="#302716";ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle="#ffd676";ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-11,y);ctx.lineTo(x+11,y);ctx.moveTo(x,y-11);ctx.lineTo(x,y+11);ctx.stroke();
  }
}
