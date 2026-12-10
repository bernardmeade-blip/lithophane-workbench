"use strict";
const sampleArt=source;
const picture=(name,image=null)=>({type:"photo",name,image,x:0,y:0,w:1,h:1,cropZoom:1,cropX:.5,cropY:.5,brightness:100,contrast:100});
const caption=()=>({type:"text",text:"Your caption",x:.1,y:.7,w:.8,h:.2,fontSize:8,textAlign:"center",textTone:245});
let layers=[picture("Alpine lake",sampleArt)], selected=0, swapFrom=null, layoutKind="free", artRatio=sampleArt.width/sampleArt.height;
let history=[], artworkDirty=true, renderedKey="", inPrep=false, replaceTarget=null, artGesture=null, importSerial=0;
const photoControls=["cropZoom","cropX","cropY","brightness","contrast"],textControls=["fontSize","textAlign","textTone"];
const modelIds=["shape","width","thin","thick","tone","pitch","wrap","teaHole","boxDepth","boxHeight","portX","portY","capTop","capBottom","capThickness","usePort","topHole","bottomHole"];
const cachedAdjustment=new WeakMap();
function notice(msg){$("notice").textContent=msg;$("notice").hidden=!msg;}
function photos(){return layers.filter(l=>l.type==="photo");}
function missingPhotos(){return photos().some(l=>!l.image);}
function snapshot(){return {layers:layers.map(l=>({...l})),selected,layoutKind,artRatio,aspect:$("artAspect").value};}
function remember(){history.push(snapshot());if(history.length>25)history.shift();}
function faceWidths(){
  const w=$("width").valueAsNumber,d=$("boxDepth").valueAsNumber,p=2*(w+d);
  return p>0&&Number.isFinite(p)?[w/p,d/p,w/p,d/p]:[.25,.25,.25,.25];
}
function canvasRatio(){
  if($("shape").value==="box"){
    const r=2*($("width").valueAsNumber+$("boxDepth").valueAsNumber)/$("boxHeight").valueAsNumber;
    if(Number.isFinite(r)&&r>0)return r;
  }
  return Number($("artAspect").value)||artRatio;
}
function arrange(kind){
  const list=photos();
  if(kind==="free"||!list.length)return;
  const widths=faceWidths();let start=0;
  const cols=kind==="row"?list.length:kind==="column"?1:Math.ceil(Math.sqrt(list.length));
  const rows=Math.ceil(list.length/cols);
  list.forEach((l,i)=>{
    if(kind==="faces"){
      Object.assign(l,{x:start,y:0,w:widths[i],h:1});start+=widths[i];
    }else Object.assign(l,{x:(i%cols)/cols,y:Math.floor(i/cols)/rows,w:1/cols,h:1/rows});
  });
}
function adjusted(l){
  if(l.brightness===100&&l.contrast===100)return l.image;
  const key=l.brightness+"/"+l.contrast,hit=cachedAdjustment.get(l.image);
  if(hit?.key===key)return hit.canvas;
  const c=document.createElement("canvas"),s=Math.min(1,2400/Math.max(l.image.width,l.image.height));
  c.width=Math.max(1,Math.round(l.image.width*s));c.height=Math.max(1,Math.round(l.image.height*s));
  const g=c.getContext("2d");g.drawImage(l.image,0,0,c.width,c.height);
  const data=g.getImageData(0,0,c.width,c.height),p=data.data;
  const lut=Uint8ClampedArray.from({length:256},(_,v)=>(v*l.brightness/100-128)*l.contrast/100+128);
  for(let i=0;i<p.length;i+=4){p[i]=lut[p[i]];p[i+1]=lut[p[i+1]];p[i+2]=lut[p[i+2]];}
  g.putImageData(data,0,0);cachedAdjustment.set(l.image,{key,canvas:c});return c;
}
function paintArt(canvas,editor){
  const g=canvas.getContext("2d"),W=canvas.width,H=canvas.height;
  g.fillStyle="white";g.fillRect(0,0,W,H);
  for(const l of layers){
    const x=l.x*W,y=l.y*H,w=l.w*W,h=l.h*H;
    g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
    if(l.type==="photo"&&l.image){
      const im=adjusted(l),k=Math.max(w/im.width,h/im.height)*l.cropZoom,sw=w/k,sh=h/k;
      g.drawImage(im,(im.width-sw)*l.cropX,(im.height-sh)*l.cropY,sw,sh,x,y,w,h);
    }else if(l.type==="text"){
      const font=H*l.fontSize/100;g.font="600 "+font+"px Arial, sans-serif";g.textAlign=l.textAlign;g.textBaseline="middle";
      g.fillStyle="rgb("+[l.textTone,l.textTone,l.textTone].join(",")+")";
      const lines=l.text.split("\n"),left=x+(l.textAlign==="center"?w/2:l.textAlign==="right"?w:0);
      lines.forEach((line,i)=>g.fillText(line,left,y+h/2+(i-(lines.length-1)/2)*font*1.12,w));
    }else if(editor){
      g.fillStyle="#d9dfd5";g.fillRect(x,y,w,h);g.fillStyle="#354739";g.textAlign="center";g.font=Math.max(12,H*.045)+"px Arial";g.fillText(l.name,x+w/2,y+h/2,w*.95);
    }
    g.restore();
  }
  if(!editor)return;
  const shape=$("shape").value;
  g.lineWidth=2;g.strokeStyle="#e6ae54";g.setLineDash([7,5]);
  if(shape==="box"){let x=0;for(const frac of faceWidths().slice(0,-1)){x+=frac;g.beginPath();g.moveTo(x*W,0);g.lineTo(x*W,H);g.stroke();}}
  if(shape==="ornament"||(shape==="cylinder"&&Number($("wrap").value)===100)){g.strokeRect(1,0,W-2,H);}
  g.setLineDash([]);
  const l=layers[selected];if(l){g.strokeStyle="#163725";g.lineWidth=5;g.strokeRect(l.x*W,l.y*H,l.w*W,l.h*H);g.strokeStyle="#adf6a0";g.lineWidth=2;g.strokeRect(l.x*W,l.y*H,l.w*W,l.h*H);}
}
function sizeCanvas(c,long){
  const r=canvasRatio();c.width=Math.max(1,Math.round(long*Math.min(1,r)));c.height=Math.max(1,Math.round(long*Math.min(1,1/r)));
}
function syncArtwork(){
  const shape=$("shape").value,key=[canvasRatio(),shape,shape==="box"?faceWidths():"",layoutKind].join("/");
  if(!artworkDirty&&renderedKey===key)return;
  if(shape==="box"&&layoutKind==="faces")arrange("faces");
  const c=document.createElement("canvas");sizeCanvas(c,2400);paintArt(c,false);source=c;
  renderedKey=key;artworkDirty=false;
  const n=photos().length;fileName=n===1?photos()[0].name.replace(/\.[^.]+$/,""):"Lithophane composition";
  $("fileName").textContent=fileName;$("fileMeta").textContent=missingPhotos()?"Add photos to the empty slots before exporting.":n+" photo layers · "+layers.filter(l=>l.type==="text").length+" text layers";
}
function refreshEditor(){
  const l=layers[selected],photo=l?.type==="photo";
  $("layoutChoice").value=layoutKind;$("artAspect").disabled=$("shape").value==="box";
  $("layoutChoice").querySelector('[value="faces"]').disabled=$("shape").value!=="box";
  const pick=$("layerPick");pick.replaceChildren();
  layers.forEach((a,i)=>pick.add(new Option((i+1)+". "+(a.type==="text"?a.text.slice(0,36)||"Text":a.name+(a.image?"":" · empty")),String(i))));
  pick.value=String(selected);$("layerTools").hidden=!l;$("photoTools").hidden=!photo;$("textTools").hidden=!l||photo;
  $("replacePhoto").disabled=!photo;$("swapPhoto").disabled=!photo||photos().length<2;
  $("swapPhoto").textContent=swapFrom===null?"Swap photos":"Select second photo";$("swapPhoto").classList.toggle("active",swapFrom!==null);
  $("undoArt").disabled=!history.length;
  $("raiseLayer").disabled=selected>=layers.length-1;$("lowerLayer").disabled=selected<=0;
  if(l){
    for(const [id,k] of [["posX","x"],["posY","y"],["frameW","w"],["frameH","h"]])$(id).value=Number((l[k]*100).toFixed(2));
    for(const id of photo?photoControls:textControls)$(id).value=l[id];
    if(!photo)$("captionText").value=l.text;
  }
  const guide=$("guideLabels");guide.replaceChildren();
  const shape=$("shape").value;
  if(shape==="box")["Front","Right","Back","Left"].forEach((name,i)=>{const label=document.createElement("span");label.style.width=faceWidths()[i]*100+"%";label.textContent=name;guide.append(label);});
  else if(shape==="ornament"||(shape==="cylinder"&&+$("wrap").value===100)){guide.textContent="Wrap seam at the left and right edges";}
  const names=photos().filter(a=>!a.image).length;
  $("artInfo").textContent=names?names+" empty photo slots · Add photos to refill them.":"Select and drag a layer to move it.";
  sizeCanvas($("artView"),1100);paintArt($("artView"),true);
}
function changed(){artworkDirty=true;refreshEditor();if(!inPrep)update();}
function page(prep){
  inPrep=prep;$("prepPane").hidden=!prep;$("modelPane").hidden=prep;
  $("prepTab").setAttribute("aria-pressed",String(prep));$("modelTab").setAttribute("aria-pressed",String(!prep));
  if(prep)refreshEditor();else update();
}
$("prepTab").onclick=()=>page(true);$("modelTab").onclick=$("toModel").onclick=()=>page(false);
$("undoArt").onclick=()=>{
  const s=history.pop();if(!s)return;
  layers=s.layers;selected=s.selected;layoutKind=s.layoutKind;artRatio=s.artRatio;$("artAspect").value=s.aspect;lastAspect=s.aspect;swapFrom=null;changed();
};
function choose(i){
  if(swapFrom!==null && layers[i]?.type==="photo" && i!==swapFrom){
    remember();const a=layers[swapFrom],b=layers[i];
    for(const k of ["name","image","file","identity",...photoControls])[a[k],b[k]]=[b[k],a[k]];
    artworkDirty=true;swapFrom=null;
  }
  selected=i;refreshEditor();
}
$("layerPick").onchange=()=>choose(Number($("layerPick").value));
$("swapPhoto").onclick=()=>{swapFrom=swapFrom===null?selected:null;refreshEditor();};
$("layoutChoice").onchange=()=>{
  const kind=$("layoutChoice").value;
  if(kind==="faces"&&photos().length>4){notice("Use four or fewer photo layers for the four-face layout.");refreshEditor();return;}
  remember();layoutKind=kind;
  if(kind==="faces"){
    const demo=photos().find(l=>l.image===sampleArt);
    if(demo)Object.assign(demo,{name:"Front photo",image:null});
    while(photos().length<4){
      const textIndex=layers.findIndex(l=>l.type==="text");
      layers.splice(textIndex<0?layers.length:textIndex,0,picture("Photo "+(photos().length+1)));
    }
  }
  arrange(kind);selected=Math.max(0,Math.min(selected,layers.length-1));changed();
};
$("artAspect").onchange=()=>{remember();history[history.length-1].aspect=lastAspect;lastAspect=$("artAspect").value;changed();};
let lastAspect="auto";
$("addText").onclick=()=>{remember();layers.push(caption());selected=layers.length-1;swapFrom=null;changed();$("captionText").focus();$("captionText").select();};
$("deleteLayer").onclick=()=>{remember();layers.splice(selected,1);selected=Math.min(selected,layers.length-1);layoutKind="free";swapFrom=null;changed();};
for(const [id,delta] of [["lowerLayer",-1],["raiseLayer",1]])$(id).onclick=()=>{
  const dest=selected+delta;if(dest<0||dest>=layers.length)return;remember();
  const [layer]=layers.splice(selected,1);layers.splice(dest,0,layer);selected=dest;layoutKind="free";swapFrom=null;changed();
};
for(const [id,key] of [["posX","x"],["posY","y"],["frameW","w"],["frameH","h"]])$(id).onchange=()=>{
  const l=layers[selected],v=$(id).valueAsNumber;if(!l||!Number.isFinite(v)){refreshEditor();return;}
  remember();layoutKind="free";const dim=key==="w"||key==="h";l[key]=Math.min(1,Math.max(dim?.01:0,v/100));
  l.x=Math.min(l.x,1-l.w);l.y=Math.min(l.y,1-l.h);changed();
};
for(const id of [...photoControls,...textControls,"captionText"]){
  $(id).onchange=()=>{
    const l=layers[selected];if(!l)return;const el=$(id),key=id==="captionText"?"text":id;
    const value=key==="text"||key==="textAlign"?el.value:el.valueAsNumber;
    if(typeof value==="number"&&(!Number.isFinite(value)||!el.checkValidity())){refreshEditor();return;}
    remember();l[key]=value;changed();
  };
}
const artView=$("artView");
function artPoint(e){const r=artView.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};}
artView.onpointerdown=e=>{
  if(e.button!==0||artGesture)return;const p=artPoint(e);
  let i=layers.findLastIndex(l=>p.x>=l.x&&p.x<=l.x+l.w&&p.y>=l.y&&p.y<=l.y+l.h&&(swapFrom===null||l.type==="photo"));
  if(i<0)return;const swapping=swapFrom!==null;choose(i);if(swapping)return;
  artGesture={id:e.pointerId,p,x:layers[i].x,y:layers[i].y,moved:false};artView.setPointerCapture(e.pointerId);
};
artView.onpointermove=e=>{
  if(!artGesture||e.pointerId!==artGesture.id)return;
  const p=artPoint(e),a=artGesture,l=layers[selected],dx=p.x-a.p.x,dy=p.y-a.p.y;
  if(!a.moved&&Math.max(Math.abs(dx),Math.abs(dy))<.004)return;
  if(!a.moved){remember();a.moved=true;layoutKind="free";}
  l.x=Math.min(1-l.w,Math.max(0,a.x+dx));l.y=Math.min(1-l.h,Math.max(0,a.y+dy));
  paintArt(artView,true);artworkDirty=true;
};
artView.onpointerup=artView.onpointercancel=artView.onlostpointercapture=e=>{
  if(artGesture?.id===e.pointerId){artGesture=null;refreshEditor();}
};
function requestPhotos(target=null){replaceTarget=target;$("file").multiple=!target;$("file").click();}
$("import").onclick=$("addImages").onclick=()=>requestPhotos();
$("replacePhoto").onclick=()=>requestPhotos(layers[selected]);
async function readPhotos(files){
  return Promise.all([...files].map(async file=>{
    const img=new Image(),url=URL.createObjectURL(file);
    try{img.src=url;await img.decode();return {name:file.name,image:img,file,identity:null};}
    finally{URL.revokeObjectURL(url);}
  }));
}
async function placePhotos(items,target=null,serial=importSerial){
  if(!items.length)return;
  if(target&&!layers.includes(target))return;
  const identities=new Map();
  if(!target&&photos().some(l=>!l.image&&l.identity)){
    for(const item of items)identities.set(item,await fileIdentity(item.file));
    if(serial!==importSerial)return;
  }
  remember();swapFrom=null;
  if(target){Object.assign(target,items[0]);selected=layers.indexOf(target);changed();return;}
  const firstImport=photos().every(l=>l.image===sampleArt) && !photos().some(l=>!l.image);
  if(firstImport){layers=layers.filter(l=>l.image!==sampleArt);artRatio=items[0].image.width/items[0].image.height;}
  const empty=photos().filter(l=>!l.image),pending=[];
  function fill(l,item){Object.assign(l,item);selected=layers.indexOf(l);}
  for(const item of items){
    const index=empty.findIndex(l=>l.name.toLowerCase()===item.name.toLowerCase()&&sameOriginal(l.identity,identities.get(item)));
    if(index>=0)fill(empty.splice(index,1)[0],item);else pending.push(item);
  }
  let added=0;
  for(const item of pending){
    if(empty.some(l=>l.identity&&l.name.toLowerCase()===item.name.toLowerCase())){
      notice("A filename matched a different original. Select its slot and use Replace photo to use the new file.");continue;
    }
    if(empty.length){fill(empty.shift(),item);continue;}
    const l=Object.assign(picture(item.name,item.image),item),next=layers.findIndex(a=>a.type==="text");
    selected=next<0?layers.length:next;layers.splice(selected,0,l);added++;
  }
  if(added){
    if(layoutKind==="faces"&&photos().length>4)layoutKind="grid";
    if(layoutKind==="free"&&firstImport&&photos().length>1)layoutKind=$("shape").value==="box"&&photos().length===4?"faces":"grid";
    if(layoutKind==="free"&&!firstImport){for(const l of photos().slice(-added)){l.x=.15;l.y=.15;l.w=.6;l.h=.6;}}
    arrange(layoutKind);
  }
  changed();
}
async function importPhotos(files,target=null){
  const serial=++importSerial;
  try{const items=await readPhotos(files);if(serial!==importSerial)return;notice("");await placePhotos(items,target,serial);}
  catch{if(serial===importSerial)notice("A photo could not be opened. Try JPEG, PNG, or WebP.");}
}
$("file").onchange=e=>{const files=Array.from(e.target.files),target=replaceTarget;replaceTarget=null;e.target.value="";importPhotos(files,target);};
for(const area of [stage,artView]){
  area.ondragover=e=>e.preventDefault();area.ondrop=e=>{e.preventDefault();importPhotos(e.dataTransfer.files);};
}

function modelValues(){
  return Object.fromEntries(modelIds.map(id=>{const el=$(id);return [id,el.type==="checkbox"?el.checked:el.value];}));
}
const fingerprints=new WeakMap();
async function fileIdentity(file){
  if(!fingerprints.has(file)){
    const result=(async()=>{
      let sha256=null;
      if(globalThis.crypto?.subtle){
        const bytes=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
        sha256=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
      }
      return {size:file.size,mime:file.type,lastModified:file.lastModified,sha256};
    })();
    fingerprints.set(file,result);
    result.catch(()=>fingerprints.delete(file));
  }
  return fingerprints.get(file);
}
function encodePhoto(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.slice(reader.result.indexOf(",")+1));
    reader.onerror=()=>reject(Error("Could not read "+file.name+"."));
    reader.readAsDataURL(file);
  });
}
function sameOriginal(expected,actual){
  if(!expected)return true;
  if(expected.size!==actual.size)return false;
  if(expected.sha256&&actual.sha256)return expected.sha256===actual.sha256;
  return expected.lastModified===actual.lastModified;
}
async function preset(include){
  const originals=layers.slice();
  const items=originals.map(l=>{
    const out={type:l.type,x:l.x,y:l.y,w:l.w,h:l.h};
    const keys=l.type==="photo"?["name",...photoControls]:["text",...textControls];
    for(const k of keys)out[k]=l[k];
    return out;
  });
  const data={format:"Lithophane Workbench",version:2,appVersion:"1.4",model:modelValues(),
    artwork:{ratio:artRatio,aspect:$("artAspect").value,layout:layoutKind,layers:items}};
  const sources=originals.map(l=>({file:l.file,identity:l.identity,sample:l.image===sampleArt}));
  for(const [i,src] of sources.entries()){
    if(items[i].type!=="photo")continue;
    if(src.sample){items[i].sample=true;continue;}
    if(src.file){
      items[i].original=await fileIdentity(src.file);
      if(include)items[i].base64=await encodePhoto(src.file);
    }else if(src.identity)items[i].original=src.identity;
  }
  return data;
}
function checkPreset(data){
  const fail=()=>{throw Error("This preset contains unsupported or invalid settings.");};
  if(data?.format!=="Lithophane Workbench"||![1,2].includes(data.version)||!data.artwork||!data.model)fail();
  const a=data.artwork,v=data.model;
  function num(n,lo,hi){if(typeof n!=="number"||!Number.isFinite(n)||n<lo||n>hi)fail();return n;}
  num(a.ratio,.00001,100000);
  if(!Array.isArray(a.layers)||a.layers.length>1000||!["free","row","column","grid","faces"].includes(a.layout))fail();
  const hasOption=(id,value)=>Array.from($(id).options).some(o=>o.value===value);
  if(!hasOption("artAspect",a.aspect))fail();
  for(const id of modelIds){
    const el=$(id),value=v[id];
    if(el.type==="checkbox"){if(typeof value!=="boolean")fail();}
    else if(el.tagName==="SELECT"){if(!hasOption(id,value))fail();}
    else{
      if(typeof value!=="string"||!value.trim())fail();
      num(Number(value),el.min===""?-1e6:Number(el.min),el.max===""?1e6:Number(el.max));
    }
  }
  const restored=a.layers.map(l=>{
    if(!l||!["photo","text"].includes(l.type))fail();
    const out={type:l.type,x:num(l.x,0,1),y:num(l.y,0,1),w:num(l.w,.00001,1),h:num(l.h,.00001,1)};
    if(out.x+out.w>1.00001||out.y+out.h>1.00001)fail();
    if(l.type==="photo"){
      if(typeof l.name!=="string"||l.name.length>1000)fail();
      if(data.version===2){
        const meta=l.original;
        if(meta!=null){
          if(!Number.isSafeInteger(meta.size)||meta.size<=0||typeof meta.mime!=="string"||
             !Number.isSafeInteger(meta.lastModified)||(meta.sha256!=null&&
             (typeof meta.sha256!=="string"||!/^[a-f0-9]{64}$/.test(meta.sha256))))fail();
          out.identity={size:meta.size,mime:meta.mime,lastModified:meta.lastModified,sha256:meta.sha256??null};
        }
        if(l.sample!==undefined&&(l.sample!==true||meta!=null||l.base64!=null))fail();
        if(l.base64!=null&&(!meta||typeof l.base64!=="string"||l.base64.length!==4*Math.ceil(meta.size/3)))fail();
      }
      Object.assign(out,{name:l.name,image:null,cropZoom:num(l.cropZoom,1,5),cropX:num(l.cropX,0,1),cropY:num(l.cropY,0,1),
        brightness:num(l.brightness,25,200),contrast:num(l.contrast,25,200)});
    }else{
      if(typeof l.text!=="string"||l.text.length>500||!["left","center","right"].includes(l.textAlign))fail();
      Object.assign(out,{text:l.text,textAlign:l.textAlign,fontSize:num(l.fontSize,1,80),textTone:num(l.textTone,0,255)});
    }
    return out;
  });
  if(a.layout==="faces"&&restored.filter(l=>l.type==="photo").length!==4)fail();
  const caps={top:v.capTop,bottom:v.capBottom,thickness:+v.capThickness,topHole:+v.topHole,bottomHole:v.usePort?+v.bottomHole:0,
    wrap:+v.wrap,teaHole:+v.teaHole,boxDepth:+v.boxDepth,boxHeight:+v.boxHeight,portX:+v.portX,portY:+v.portY};
  PanelMesh.layout(+v.width,Number(a.aspect)||a.ratio,+v.thin,+v.thick,+v.pitch,v.shape,caps);
  return restored;
}
async function restorePreset(data,serial=++importSerial){
  const next=checkPreset(data),a=data.artwork;
  const available=photos().filter(l=>l.file);
  for(const [i,l] of next.entries()){
    if(l.type!=="photo")continue;
    const entry=a.layers[i];
    if(data.version===2&&entry.sample){l.image=sampleArt;continue;}
    if(data.version===2&&entry.base64!=null){
      const meta=l.identity;
      let bytes;
      try{
        bytes=typeof Uint8Array.fromBase64==="function"?Uint8Array.fromBase64(entry.base64):Uint8Array.from(atob(entry.base64),c=>c.charCodeAt(0));
      }catch{throw Error("Invalid embedded photo: "+l.name);}
      if(bytes.length!==meta.size)throw Error("Incomplete embedded photo: "+l.name);
      const file=new File([bytes],l.name,{type:meta.mime,lastModified:meta.lastModified});
      if(!sameOriginal(meta,await fileIdentity(file)))throw Error("Embedded photo failed verification: "+l.name);
      const [item]=await readPhotos([file]);
      Object.assign(l,item);
    }else{
      const candidates=available.filter(item=>item.name===l.name);
      if(!l.identity&&new Set(candidates.map(c=>c.file)).size!==1)continue;
      for(const item of candidates){
        if(sameOriginal(l.identity,await fileIdentity(item.file))){
          l.file=item.file;l.image=item.image;break;
        }
      }
    }
  }
  if(serial!==importSerial)return;
  history=[];swapFrom=null;replaceTarget=null;artGesture=null;
  for(const id of modelIds){const el=$(id);if(el.type==="checkbox")el.checked=data.model[id];else el.value=data.model[id];}
  previousShape=data.model.shape;sizes[previousShape]=Number(data.model.width);
  layers=next;selected=next.length?0:-1;layoutKind=a.layout;artRatio=a.ratio;lastAspect=a.aspect;$("artAspect").value=a.aspect;
  artworkDirty=true;renderedKey="";update();resetLight();page(true);
  notice(missingPhotos()?"Preset restored. Add photos to match filenames, or select a slot and choose Replace photo.":"Preset restored.");
}
$("savePreset").onclick=async ()=>{
  const button=$("savePreset"),include=$("includePhotos").checked;
  button.disabled=true;notice("Preparing preset…");
  try{
    const data=await preset(include);checkPreset(data);
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.download="Lithophane-"+data.model.shape+"-preset"+(include&&data.artwork.layers.some(l=>l.base64)?"-with-photos":"")+".json";a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    const embedded=data.artwork.layers.filter(l=>l.base64).length;
    const empty=data.artwork.layers.filter(l=>l.type==="photo"&&!l.sample&&!l.base64).length;
    notice("Preset downloaded. "+embedded+" original photos included."+(empty?" Reconnect photos for "+empty+" slots when reopening.":""));
  }catch(e){notice(e.message);}finally{button.disabled=false;}
};
$("loadPreset").onclick=()=>$("presetFile").click();
$("presetFile").onchange=async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  const serial=++importSerial;
  notice("Opening preset…");
  try{await restorePreset(JSON.parse(await file.text()),serial);}catch(err){if(serial===importSerial)notice(err instanceof SyntaxError?"Choose a valid Lithophane Workbench JSON preset.":err.message);}
};
update();resetLight();
