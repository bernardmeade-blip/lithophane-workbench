"use strict";
const PanelMesh = (() => {
  function layout(size, aspect, thin, thick, pitch, shape="flat", options={}) {
    if (!["flat","half","full","cylinder","ornament","box"].includes(shape)) throw new Error("Choose a panel shape.");
    const wrap=shape==="cylinder"?options.wrap:shape==="half"?50:100;
    if(!Number.isFinite(wrap)||wrap<1||wrap>100)throw new Error("Choose a wrap from 1 to 100%.");
    const angle=2*Math.PI*wrap/100, closed=wrap===100;
    const radius = shape === "flat" ? 0 : size/2;
    const box=shape==="box", side=options.boxDepth;
    if(box && (!Number.isFinite(side)||side<5||side>300))throw Error("Choose an inner box depth from 5 to 300 mm.");
    const width=box?2*(size+side):shape==="flat"?size:radius*angle;
    const height=box?options.boxHeight:shape==="ornament"?size:width/aspect;
    if (![size, height, thin, thick, pitch].every(Number.isFinite) || size < 5 || size > 300 || height < 1 || height > 300)
      throw new Error("Choose dimensions from 5–300 mm that give a panel height from 1–300 mm.");
    if (thin < 0.2 || thin > 10 || thick > 15 || thick <= thin)
      throw new Error("Use 0.2–10 mm for highlights and a larger shadow thickness up to 15 mm.");
    if (pitch <= 0) throw new Error("Choose a positive mesh spacing.");
    if(shape==="ornament")return ornamentLayout(size,thin,thick,pitch,options);
    const across=Math.max(4,Math.ceil(size/pitch)),along=box?Math.max(4,Math.ceil(side/pitch)):0;
    const columns = box?2*(across+along):Math.max(shape === "flat" ? 1 : 12, Math.ceil(width/pitch));
    const nx = columns + (shape!=="flat" && closed ? 0 : 1), ny = Math.ceil(height/pitch)+1;
    const caps=shape==="flat"?{}:options;
    const capThickness=caps.thickness??1.6;
    const totalHeight=height+(caps.top?capThickness:0)+(caps.bottom?capThickness:0);
    let triangles = shape === "flat" ? 2*(nx-1)*(ny-1) + 6*(nx+ny-2)
      : 4*columns*ny + (!closed ? 4*(ny-1) : 0);
    for(const end of ["top","bottom"]){
      if(!caps[end])continue;
      const hole=caps[end+"Hole"]??0;
      if(!Number.isFinite(capThickness)||capThickness<.2||capThickness>15)throw new Error("Choose a cap thickness from 0.2 to 15 mm.");
      if(!Number.isFinite(hole)||hole<0||hole>=size)throw new Error("The "+end+" opening must be smaller than the inner diameter. Use 0 for a solid cap.");
      if(box && hole){
        const x=end==="bottom"?options.portX:0,y=end==="bottom"?options.portY:0;
        if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)+hole/2>=size/2||Math.abs(y)+hole/2>=side/2)
          throw Error("The entire opening must fit inside the box. Reduce its diameter or offset.");
      }
      if(end==="bottom" && hole && !closed){
        const sine=Math.sin(Math.min(Math.PI,angle)/2);
        const limit=size*sine/(1+sine);
        if(hole>=limit)throw new Error("For this wrap, use a bottom opening smaller than "+limit.toFixed(1)+" mm.");
        const steps=Math.max(32,Math.ceil(radius/pitch));
        triangles+=8*columns+16*steps+4;
      }else triangles+=(hole?8:4)*columns+(!closed?8:0);
    }
    const bytes = 84 + 50*triangles;
    if (bytes > 100000000) throw new Error("This mesh exceeds 100 MB. Use coarser spacing or reduce the width.");
    return {shape, size, across,along, radius, angle, closed, wrap, pitch, width, height, totalHeight, caps, capThickness, thin, thick, nx, ny, triangles, bytes};
  }
  function depth(r,g,b,thin,thick,tone) {
    const luma = (0.2126*r + 0.7152*g + 0.0722*b)/255;
    return thick - (thick-thin)*Math.pow(luma,1/tone);
  }
  function encode(m, rgba, tone) {
    const {triangles,bytes} = m;
    const buffer = new ArrayBuffer(bytes), out = new DataView(buffer);
    out.setUint32(80, triangles, true);
    let offset = 84;
    function triple(x,y,z) {
      for (const v of [x,y,z]) { out.setFloat32(offset,v,true); offset+=4; }
    }
    function facet(a,b,c) {
      const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2];
      const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
      const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx, length=Math.hypot(x,y,z);
      triple(x/length,y/length,z/length);
      for(const p of [a,b,c]) triple(p[0],p[1],p[2]);
      offset+=2;
    }
    visitFaces(m,rgba,tone,facet);
    return buffer;
  }
  function visitFaces(m,rgba,tone,facet) {
    const {width,height,thin,thick,nx,ny}=m;
    function point(i,j) {
      const k=4*((ny-1-j)*nx+i);
      return [i*width/(nx-1),j*height/(ny-1),depth(rgba[k],rgba[k+1],rgba[k+2],thin,thick,tone)];
    }
    if(m.shape==="ornament"){writeOrnament(m,rgba,tone,facet);return;}
    if (m.shape !== "flat") {
      writeCurvedWall(m,rgba,tone,facet);
      return;
    }
    // Walk the perimeter counterclockwise as seen from the image side.
    const centre=[width/2,height/2,0];
    function closeEdge(a,b) {
      const p=[a[0],a[1],0], q=[b[0],b[1],0];
      facet(p,q,b); facet(p,b,a); facet(centre,q,p);
    }
    let lower=Array.from({length:nx},(_,i)=>point(i,0));
    for(let j=0;j<ny-1;j++) {
      const upper=Array.from({length:nx},(_,i)=>point(i,j+1));
      for(let i=0;i<nx-1;i++) {
        facet(lower[i],lower[i+1],upper[i+1],true); facet(lower[i],upper[i+1],upper[i],true);
        if(j===0) closeEdge(lower[i],lower[i+1]);
        if(j===ny-2) closeEdge(upper[i+1],upper[i]);
      }
      closeEdge(upper[0],lower[0]); closeEdge(lower[nx-1],upper[nx-1]);
      lower=upper;
    }
  }
  function writeCurvedWall(m,rgba,tone,facet) {
    const {nx,ny,radius,height,angle,thin,thick}=m;
    const full=m.closed, segments=full?nx:nx-1;
    const directions=Array.from({length:nx},(_,i)=>{
      if(m.shape==="box"){
        const w=m.across,d=m.along;
        if(i<w)return [2*i/w-1,-1];
        if(i<w+d)return [1,2*(i-w)/d-1];
        if(i<2*w+d)return [1-2*(i-w-d)/w,1];
        return [-1,1-2*(i-2*w-d)/d];
      }
      const a=angle*(i/segments-.5);
      return [Math.sin(a),-Math.cos(a)];
    });
    function row(j) {
      const z=height*j/(ny-1)+(m.caps.bottom?m.capThickness:0);
      return directions.map(([x,y],i)=>{
        const k=4*((ny-1-j)*nx+i);
        const outer=radius+depth(rgba[k],rgba[k+1],rgba[k+2],thin,thick,tone);
        const halfDepth=m.shape==="box"?m.caps.boxDepth/2:radius;
        return {inside:[radius*x,halfDepth*y,z], outside:[outer*x,(halfDepth+outer-radius)*y,z]};
      });
    }
    function quad(a,b,c,d,photo=false){ facet(a,b,c,photo); facet(a,c,d,photo); }
    function cap(ring,end){
      const top=end==="top",dz=(top?1:-1)*m.capThickness;
      const hole=(m.caps[end+"Hole"]||0)/2;
      if(!top && hole && !full){partialBase(m,ring,hole,facet);return;}
      const face=top?facet:(a,b,c)=>facet(c,b,a);
      const patch=(a,b,c,d)=>{face(a,b,c);face(a,c,d);};
      const raised=p=>[p[0],p[1],p[2]+dz];
      const section=ring.map((p,i)=>{
        const cx=m.shape==="box"&&!top&&hole?m.caps.portX:0,cy=m.shape==="box"&&!top&&hole?m.caps.portY:0;
        const dx=p.inside[0]-cx,dy=p.inside[1]-cy,r=Math.hypot(dx,dy);
        const h=[cx+hole*dx/r,cy+hole*dy/r,p.inside[2]];
        return {o:p.outside,r:p.inside,h,O:raised(p.outside),R:raised(p.inside),H:raised(h)};
      });
      for(let i=0;i<segments;i++){
        const a=section[i],b=section[(i+1)%nx];
        patch(a.o,b.o,b.O,a.O);
        patch(a.O,b.O,b.R,a.R);
        if(hole){
          patch(a.R,b.R,b.H,a.H);
          patch(b.r,a.r,a.h,b.h);
          patch(b.h,a.h,a.H,b.H);
        }else{
          face(a.R,b.R,a.H);face(b.r,a.r,a.h);
        }
      }
      if(!full){
        const a=section[0],b=section[nx-1];
        patch(a.h,a.r,a.R,a.H);patch(a.r,a.o,a.O,a.R);
        patch(b.r,b.h,b.H,b.R);patch(b.o,b.r,b.R,b.O);
      }
    }
    let lower=row(0);
    if(m.caps.bottom)cap(lower,"bottom");
    for(let j=1;j<ny;j++){
      const upper=row(j);
      for(let i=0;i<segments;i++){
        const next=(i+1)%nx;
        const a=lower[i],b=lower[next],c=upper[next],d=upper[i];
        quad(a.outside,b.outside,c.outside,d.outside,true);
        quad(b.inside,a.inside,d.inside,c.inside);
        if(j===1 && !m.caps.bottom) quad(a.inside,b.inside,b.outside,a.outside);
        if(j===ny-1 && !m.caps.top) quad(d.outside,c.outside,c.inside,d.inside);
      }
      if(!full){
        const left=lower[0],upLeft=upper[0],right=lower[nx-1],upRight=upper[nx-1];
        quad(left.inside,left.outside,upLeft.outside,upLeft.inside);
        quad(right.outside,right.inside,upRight.inside,upRight.outside);
      }
      lower=upper;
    }
    if(m.caps.top)cap(lower,"top");
  }
  // A partial cap carries a complete circular opening inside the sector.
  function partialBase(m,ring,hole,facet){
    const steps=Math.max(32,Math.ceil(m.radius/m.pitch));
    const rim=ring.map(p=>p.inside), n=rim.length;
    const first=rim[0],last=rim[n-1],z=first[2];
    for(let k=1;k<=steps;k++)rim.push([last[0]*(1-k/steps),last[1]*(1-k/steps),z]);
    for(let k=1;k<steps;k++)rim.push([first[0]*k/steps,first[1]*k/steps,z]);
    const centreY=-m.radius/(1+Math.sin(Math.min(Math.PI,m.angle)/2));
    const down=p=>[p[0],p[1],0];
    const quad=(a,b,c,d)=>{facet(a,b,c);facet(a,c,d);};
    const inner=rim.map(p=>{
      const dx=p[0],dy=p[1]-centreY,k=hole/Math.hypot(dx,dy);
      return [dx*k,centreY+dy*k,z];
    });
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length,a=rim[i],b=rim[j],p=inner[i],q=inner[j];
      quad(a,b,q,p);quad(down(p),down(q),down(b),down(a));
      quad(down(q),down(p),p,q);
      if(i>=n-1){quad(down(a),down(b),b,a);continue;}
      const u=ring[i].outside,v=ring[j].outside;
      quad(down(u),down(v),v,u);quad(down(a),down(b),down(v),down(u));
    }
    const left=ring[0],right=ring[n-1];
    quad(down(left.inside),down(left.outside),left.outside,left.inside);
    quad(down(right.outside),down(right.inside),right.inside,right.outside);
  }

  function ornamentLayout(size,thin,thick,pitch,options){
    const opening=options.teaHole??40, radius=size/2;
    if(size<35 || !Number.isFinite(opening)||opening<5||opening>size-6)
      throw new Error("Use a globe inner diameter of at least 35 mm and an opening from 5 mm to 6 mm below that diameter.");
    const neck=Math.min(7,radius*.24),eye=5.5,eyeDepth=2.2;
    const start=Math.asin(opening/size),end=Math.PI-Math.asin(neck/radius);
    const height=radius*(Math.cos(start)-Math.cos(end));
    const totalHeight=height+2+eye*1.7;
    const width=Math.PI*size;
    const nx=8*Math.ceil(Math.max(32,width/pitch)/8);
    const ny=1+Math.ceil(radius*(end-start)/pitch);
    const archSegments=32, eyeSegments=archSegments+3;
    const baseSteps=16, sideSteps=5;
    // Shell, foot rim, closed inside crown, transition to the eye, then the eyelet.
    const triangles=4*nx*(ny-1)+4*nx+4+8*eyeSegments-2+4*(baseSteps-1+2*(sideSteps-1));
    const bytes=84+50*triangles;
    if(bytes>100000000)throw new Error("Use coarser mesh spacing or a smaller ornament to stay under 100 MB.");
    return {shape:"ornament",size,radius,thin,thick,pitch,opening,start,end,height,totalHeight,width,nx,ny,
      eye,eyeDepth,archSegments,baseSteps,sideSteps,caps:options,triangles,bytes};
  }
  function writeOrnament(m,rgba,tone,facet){
    const {nx,ny,radius,start,end,eye,eyeDepth}=m;
    const directions=Array.from({length:nx},(_,i)=>{
      const angle=2*Math.PI*(i/nx-.5);
      return [Math.sin(angle),-Math.cos(angle)];
    });
    const quad=(a,b,c,d,photo=false)=>{facet(a,b,c,photo);facet(a,c,d,photo);};
    function row(j){
      const phi=start+(end-start)*j/(ny-1),axis=-radius*Math.cos(phi);
      const z=radius*(Math.cos(start)-Math.cos(phi)),r=radius*Math.sin(phi);
      return directions.map(([x,y],i)=>{
        const k=4*((ny-1-j)*nx+i),t=depth(rgba[k],rgba[k+1],rgba[k+2],m.thin,m.thick,tone);
        const ro=Math.sqrt((radius+t)**2-axis**2);
        return {outer:[ro*x,ro*y,z],inner:[r*x,r*y,z]};
      });
    }
    let lower=row(0);
    for(let j=1;j<ny;j++){
      const upper=row(j);
      for(let i=0;i<nx;i++){
        const k=(i+1)%nx,a=lower[i],b=lower[k],c=upper[k],d=upper[i];
        quad(a.outer,b.outer,c.outer,d.outer,true);
        quad(b.inner,a.inner,d.inner,c.inner);
        if(j===1)quad(a.inner,b.inner,b.outer,a.outer);
      }
      lower=upper;
    }
    // Loft the crown directly onto the rectangular underside of a vertical pierced eye.
    const base=m.height+2,centreZ=base+.7*eye;
    const corners=[[-eye,eyeDepth,base],[-eye,-eyeDepth,base],[eye,-eyeDepth,base],[eye,eyeDepth,base]];
    const ceiling=[0,0,m.height];
    for(let side=0;side<4;side++){
      const a=corners[side],b=corners[(side+1)%4];
      const first=nx/8+side*nx/4;
      for(let k=0;k<nx/4;k++){
        const i=(first+k)%nx,j=(i+1)%nx;
        facet(lower[i].outer,lower[j].outer,a);
        facet(lower[j].inner,lower[i].inner,ceiling);
      }
      facet(lower[(first+nx/4)%nx].outer,b,a);
    }
    const profile=[[-eye,base],[eye,base]];
    for(let k=0;k<=m.archSegments;k++){
      const t=k*Math.PI/m.archSegments;
      profile.push([eye*Math.cos(t),centreZ+eye*Math.sin(t)]);
    }
    const loop=profile.map(([x,z])=>{
      const angle=Math.atan2(z-centreZ,x),hx=2.8*Math.cos(angle),hz=centreZ+2.8*Math.sin(angle);
      return {front:[x,-eyeDepth,z],back:[x,eyeDepth,z],innerFront:[hx,-eyeDepth,hz],innerBack:[hx,eyeDepth,hz]};
    });
    for(let i=0;i<loop.length;i++){
      const a=loop[i],b=loop[(i+1)%loop.length];
      // Subdivide the circular bore independently of the long, flat bottom edge.
      const steps=i===0?m.baseSteps:(i===1||i===loop.length-1)?m.sideSteps:1;
      const startAngle=Math.atan2(a.innerFront[2]-centreZ,a.innerFront[0]);
      const finishAngle=Math.atan2(b.innerFront[2]-centreZ,b.innerFront[0]);
      const sweep=(finishAngle-startAngle+2*Math.PI)%(2*Math.PI);
      facet(a.front,b.front,b.innerFront);facet(b.back,a.back,b.innerBack);
      let front=a.innerFront,back=a.innerBack;
      for(let j=1;j<=steps;j++){
        const angle=startAngle+sweep*j/steps;
        const x=2.8*Math.cos(angle),z=centreZ+2.8*Math.sin(angle);
        const f=j===steps?b.innerFront:[x,-eyeDepth,z],g=j===steps?b.innerBack:[x,eyeDepth,z];
        facet(a.front,f,front);facet(a.back,back,g);
        quad(front,f,g,back);front=f;back=g;
      }
      if(i!==0)quad(b.front,a.front,a.back,b.back);
    }
  }
  return {layout,depth,encode,visitFaces};
})();
if (typeof module !== "undefined") module.exports = PanelMesh;
