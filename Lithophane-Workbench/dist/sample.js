"use strict";
// A deterministic illustrated sample keeps the editor usable offline.
function alpineSample() {
  const c=document.createElement("canvas"); c.width=1000; c.height=720;
  const g=c.getContext("2d"), w=c.width,h=c.height;
  let seed=9250;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296;}
  function grey(v){return "rgb("+[v,v,v].join(",")+")";}
  const sky=g.createLinearGradient(0,0,0,480);
  sky.addColorStop(0,"#777d80");sky.addColorStop(.8,"#f5eddb");sky.addColorStop(1,"#faf6e9");
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  g.fillStyle="#fff8e5";g.beginPath();g.arc(745,160,58,0,Math.PI*2);g.fill();
  function ridge(points,noise,base,snow){
    const heights=[];
    for(let x=0,seg=1;x<=w;x++){
      while(seg<points.length-1 && x>points[seg][0])seg++;
      const a=points[seg-1],b=points[seg],t=(x-a[0])/(b[0]-a[0]);
      heights.push(a[1]+(b[1]-a[1])*t+noise*(Math.sin(x*.044)+.52*Math.sin(x*.167)+.26*Math.sin(x*.39)));
    }
    g.fillStyle=grey(base);g.beginPath();g.moveTo(0,h);
    heights.forEach((y,x)=>g.lineTo(x,y));g.lineTo(w,h);g.fill();
    if(snow)for(let x=0;x<w;x++){
      const y=heights[x],slope=(heights[Math.min(w,x+8)]-heights[Math.max(0,x-8)])/16;
      const top=Math.max(0,Math.min(1,(400-y)/144)),length=(16+75*top)*(1+.55*Math.sin(x*.065))*(.48+rnd()*.6);
      g.strokeStyle=grey(Math.round(Math.min(248,base+28+top*45+Math.max(0,slope)*20)));
      g.beginPath();g.moveTo(x,y);g.lineTo(x-length*.39,y+length);g.stroke();
    }
    return heights;
  }
  ridge([[0,330],[80,300],[138,328],[242,204],[300,271],[381,218],[449,293],[530,175],[621,281],[681,245],[780,321],[905,212],[1000,263]],4,168,true);
  ridge([[0,320],[76,285],[135,314],[240,238],[278,196],[312,236],[350,211],[421,301],[465,276],[540,354],[623,290],[664,306],[720,269],[815,356],[910,302],[1000,331]],5,119,true);
  const far=ridge([[0,345],[120,387],[230,364],[365,422],[520,387],[665,414],[820,362],[1000,350]],3,99,false);
  function tree(x,y,size,v) {
    g.fillStyle=grey(v);g.beginPath();g.moveTo(x,y-size);g.lineTo(x-size*.17,y-size*.42);g.lineTo(x-size*.09,y-size*.47);
    g.lineTo(x-size*.24,y);g.lineTo(x+size*.24,y);g.lineTo(x+size*.09,y-size*.47);g.lineTo(x+size*.17,y-size*.42);g.closePath();g.fill();
  }
  for(let x=0;x<w;x+=3+rnd()*4)tree(x,far[x|0]+5,7+rnd()*16,91);
  const shore=455;
  g.save();g.translate(0,shore*2);g.scale(1,-1);
  g.drawImage(c,0,0,w,shore,0,0,w,shore);g.restore();
  g.fillStyle="rgba(160,173,177,.28)";g.fillRect(0,shore,w,h-shore);
  for(let i=0;i<3200;i++){const y=shore+rnd()*(h-shore);g.fillStyle="rgba(237,239,226,"+(rnd()*.43)+")";g.fillRect(rnd()*w,y,2+rnd()*(5+(y-shore)*.11),.7+rnd());}
  const bank=ridge([[0,386],[70,423],[150,466],[263,492],[373,514],[456,532],[0+w,725]],2,62,false);
  // Expose the lake to the right of a tapering wooded headland.
  // The diagonal bank gives the print a continuous dark foreground.
  for(let x=0;x<410;x+=3+rnd()*8)tree(x,bank[x|0]+4,10+(1-x/460)*(20+rnd()*76),39+(rnd()*20|0));
  return c;
}
