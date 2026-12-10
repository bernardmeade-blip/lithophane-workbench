"use strict";
const $=id=>document.getElementById(id);
let source=alpineSample(), fileName="Alpine lake", mode="backlit", model=null, busy=false, requestId=0;
const raster=document.createElement("canvas"), ctx=raster.getContext("2d",{willReadFrequently:true});
const view=$("view"), display=view.getContext("2d");
let scene=null, pendingFrame=0, dragMode="orbit";
const cameraInputs=["yaw","tilt","zoom","lightX","lightY","lightZ"];
let previousShape="flat";
const sizes={flat:120,cylinder:60,ornament:80,box:65};
function report(text,error=false){$("message").textContent=text;$("message").classList.toggle("error",error);}
function sample(nx,ny,image=source){
  raster.width=nx;raster.height=ny;ctx.fillStyle="white";ctx.fillRect(0,0,nx,ny);
  ctx.imageSmoothingQuality="high";ctx.drawImage(image,0,0,nx,ny);
  return ctx.getImageData(0,0,nx,ny);
}
function resetLight(){
  $("lightX").value=mode==="relief"?-75:0;
  $("lightY").value=mode==="relief"?-145:(model?.shape==="flat"?80:0);
  $("lightZ").value=mode==="relief"?75:0;
}
function settings(){
  const values=Object.fromEntries(cameraInputs.map(id=>[id,Number($(id).value)]));
  return {...values,mode,markLight:dragMode==="lamp"};
}
function draw(){
  pendingFrame=0;
  const stage=$("stage");
  const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
  const factor=Math.min(1,850/width,720/height);
  const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
  if(view.width!==w)view.width=w;
  if(view.height!==h)view.height=h;
  if(scene && mode!=="original")paintScene(display,scene,settings());
  else{
    display.clearRect(0,0,w,h);
    const scale=.84*Math.min(w/source.width,h/source.height),sw=scale*source.width,sh=scale*source.height;
    display.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh);
  }
}
function queueDraw(){
  $("yawOut").textContent=$("yaw").value+"°";
  $("tiltOut").textContent=$("tilt").value+"°";
  $("zoomOut").textContent=$("zoom").value+"%";
  if(!pendingFrame)pendingFrame=requestAnimationFrame(draw);
}
function refreshView(){
  $("sceneControls").hidden=!model || mode==="original";
  $("previewInfo").textContent=!model?"Check panel settings":({backlit:"Simulated backlight",relief:"Surface shading",original:"Source image",mesh:scene?"Preview mesh · "+scene.triangles.length.toLocaleString()+" triangles · STL "+model.triangles.toLocaleString():"Preview mesh"})[mode];
  queueDraw();
}
function buildScene(){
  scene=null;
  if(model){
    const previewPitch=Math.max(Number($("pitch").value),model.width/(mode==="mesh"?68:210),model.height/(mode==="mesh"?48:155));
    const m=PanelMesh.layout(model.size,source.width/source.height,model.thin,model.thick,previewPitch,model.shape,model.caps);
    scene=makeScene(m,sample(m.nx,m.ny).data,Number($("tone").value));
  }
  refreshView();
}
function update(){
  model=null;report("");$("estimate").textContent="";
  const shape=$("shape").value;
  const shapeChanged=shape!==previousShape;
  if(shapeChanged){
    const entered=$("width").valueAsNumber;
    if(Number.isFinite(entered))sizes[previousShape]=entered;
    $("width").value=sizes[shape];
    previousShape=shape;
  }
  syncArtwork();
  const ratio=source.width/source.height;
  const size=$("width").valueAsNumber,wrap=$("wrap").valueAsNumber;
  const ornament=shape==="ornament",cylinder=shape==="cylinder",box=shape==="box";
  $("boxGroup").hidden=!box;
  $("wrapField").hidden=!cylinder;$("ornamentGroup").hidden=!ornament;
  $("aspectNote").textContent=box?"Artwork wraps from front to right, back and left.":ornament?"The photo wraps once around the globe, from the opening to the crown.":"Height follows the photo’s aspect ratio.";
  $("sizeLabel").textContent=shape==="flat"?"Width":box?"Inner width":ornament?"Globe inner diameter":"Inner diameter";
  $("heightLabel").textContent=ornament?"Overall height":"Photo height";
  $("height").textContent="—";$("wrapInfo").hidden=true;
  $("toneValue").textContent=Number($("tone").value).toFixed(2)+"×";
  const caps={top:$("capTop").checked,bottom:$("capBottom").checked,thickness:$("capThickness").valueAsNumber,
    topHole:$("topHole").valueAsNumber,bottomHole:$("usePort").checked?$("bottomHole").valueAsNumber:0,
    wrap,boxDepth:$("boxDepth").valueAsNumber,boxHeight:$("boxHeight").valueAsNumber,portX:$("portX").valueAsNumber,portY:$("portY").valueAsNumber,teaHole:$("teaHole").valueAsNumber};
  $("capGroup").hidden=!(cylinder||box);$("capNote").hidden=box;
  $("offsetGroup").hidden=!(box&&caps.bottom&&$("usePort").checked);$("capSettings").hidden=!caps.top&&!caps.bottom;
  $("topHoleLabel").hidden=!caps.top;$("lightPortOption").hidden=!caps.bottom;
  $("bottomHoleLabel").hidden=!caps.bottom||!$("usePort").checked;
  try {
    if((box||cylinder)&&caps.bottom&&$("usePort").checked&&!(caps.bottomHole>0))throw Error("Enter a positive diameter for the bottom light opening.");
    model=PanelMesh.layout(size,ratio,$("thin").valueAsNumber,$("thick").valueAsNumber,Number($("pitch").value),shape,caps);
    $("height").textContent=(ornament?model.totalHeight:model.height).toFixed(1);
    if(cylinder){
      $("wrapInfo").hidden=false;
      $("wrapInfo").textContent="Image arc "+model.width.toFixed(1)+" mm · "+(wrap*3.6).toFixed(1)+"° · Maximum outer diameter "+(size+2*model.thick).toFixed(1)+" mm.";
      if(caps.top||caps.bottom)$("wrapInfo").textContent+=" Overall height with caps "+model.totalHeight.toFixed(1)+" mm.";
    }
    if(box){$("wrapInfo").hidden=false;$("wrapInfo").textContent="Inner footprint "+size+" × "+caps.boxDepth+" mm · Overall height "+model.totalHeight.toFixed(1)+" mm";}
    $("estimate").textContent=model.triangles.toLocaleString()+" triangles · "+(model.bytes/1e6).toFixed(1)+" MB";
  } catch(e){report(e.message,true);}
  if(shapeChanged)resetLight();
  $("save").disabled=busy||!model||missingPhotos();buildScene();
}
for(const input of document.querySelectorAll("#modelPane aside input:not([type=file]),#modelPane aside select"))input.addEventListener("input",update);
for(const id of cameraInputs)$(id).oninput=queueDraw;
$("resetView").onclick=()=>{$("yaw").value=0;$("tilt").value=8;$("zoom").value=100;queueDraw();};
$("resetLight").onclick=()=>{resetLight();queueDraw();};
for(const id of ["orbit","lamp"])$(id).onclick=()=>{
  dragMode=id;
  for(const tool of ["orbit","lamp"])$(tool).setAttribute("aria-pressed",String(tool===id));
  $("gesture").textContent=id==="orbit"?"Drag the preview to turn and tilt the panel.":"Drag to move the light across this view. Adjust depth with the light controls.";
  queueDraw();
};
let drag=null;
const stage=$("stage");
stage.onpointerdown=e=>{
  if(!scene||mode==="original"||drag||e.button!==0)return;
  stage.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:settings()};
};
stage.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,start=drag.start;
  if(dragMode==="orbit"){
    $("yaw").value=((start.yaw-dx*.55+540)%360+360)%360-180;
    $("tilt").value=start.tilt+dy*.5;
  }else{
    const {right,up}=cameraAxes(start.yaw,start.tilt);
    const scale=.82*Math.min(stage.clientWidth,stage.clientHeight)*start.zoom/100/scene.span;
    for(const [i,id] of ["lightX","lightY","lightZ"].entries()){
      const unit=i===2?scene.height/2:scene.lampScale;
      $(id).value=start[id]+100*(dx*right[i]-dy*up[i])/(scale*unit);
    }
  }
  queueDraw();
};
stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null;};
for(const b of document.querySelectorAll("[data-mode]"))b.onclick=()=>{
  const changeLighting=mode!==b.dataset.mode && ["backlit","relief"].includes(b.dataset.mode);
  mode=b.dataset.mode;
  if(changeLighting)resetLight();
  for(const t of document.querySelectorAll("[data-mode]"))t.setAttribute("aria-pressed",String(t===b));
  buildScene();
};
function exportMesh(m,rgba,tone){
  return new Promise((resolve,reject)=>{
    const worker=new Worker("export-worker.js");
    worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data.buffer);};
    worker.onerror=()=>{worker.terminate();reject(Error("STL generation failed. Try a coarser mesh."));};
    worker.postMessage({model:m,rgba,tone},[rgba.buffer]);
  });
}
$("save").onclick=async()=>{
  if(!model||busy||missingPhotos())return;
  const m=model,image=source,tone=Number($("tone").value);
  const suffix=m.shape==="cylinder"?"cylinder-"+m.wrap+"pct-ID":m.shape+"-";
  const name=fileName+"-"+suffix+m.size+"mm.stl";
  busy=true;$("save").disabled=true;report("");
  try{
    let handle=null;
    if(typeof window.showSaveFilePicker==="function"){
      try{
        handle=await window.showSaveFilePicker({suggestedName:name,startIn:"downloads",types:[{description:"STL mesh",accept:{"application/octet-stream":[".stl"]}}]});
      }catch(e){
        if(e.name==="AbortError"){report("Save cancelled.");return;}
        if(!["SecurityError","NotAllowedError","NotSupportedError"].includes(e.name))throw e;
      }
    }
    $("save").textContent="Building STL…";
    const data=sample(m.nx,m.ny,image).data,buffer=await exportMesh(m,data,tone);
    const blob=new Blob([buffer],{type:"application/octet-stream"});
    if(handle){
      const stream=await handle.createWritable();
      try{await stream.write(blob);await stream.close();}catch(error){try{await stream.abort();}catch{}throw error;}
      report("Saved "+handle.name);
    }else{
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);report("STL sent to your browser’s downloads.");
    }
  }catch(e){report(e.message,true);}
  finally{busy=false;$("save").disabled=!model||missingPhotos();$("save").textContent="Download STL";}
};
new ResizeObserver(queueDraw).observe(stage);
