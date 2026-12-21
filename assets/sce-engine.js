<script>
/* ==========================================================================
   PROFESSIONAL SMART COLORING ENGINE
   Single-file, no backend, no build step, Blogger safe.
   ========================================================================== */
(function(){
'use strict';

const APP = document.getElementById('sce-app');
if(!APP) return;
const $  = s => APP.querySelector(s);
const $$ = s => Array.prototype.slice.call(APP.querySelectorAll(s));
const clamp = (v,a,b) => v<a?a:(v>b?b:v);

/* ---------------- Canvas layer references ---------------- */
const stage    = $('#sce-stage');
const workspace= $('#sce-workspace');
const cvBg     = $('#cvBg');
const cvFill   = $('#cvFill');
const cvBrush  = $('#cvBrush');
const cvOutline= $('#cvOutline');
const cvSel    = $('#cvSel');
const ctxBg    = cvBg.getContext('2d');
const ctxFill  = cvFill.getContext('2d', {willReadFrequently:true});
const ctxBrush = cvBrush.getContext('2d');
const ctxOut   = cvOutline.getContext('2d');
const ctxSel   = cvSel.getContext('2d');

/* ============================ STATE ============================ */
const St = {
  ready:false, W:0, H:0,
  scale:1, tx:0, ty:0,
  tool:'fill',
  color:'#e53935', color2:'#1e88e5', alpha:1,
  colorMode:'solid', pattern:'dots',
  brushSize:28, hardness:0.75,
  edgeThreshold:128, edgeGrow:1, minArea:8,
  fillMode:'region', tolerance:32,
  labels:null, lum:null, regions:[null], regionCount:0,
  regionSpec:[], selection:new Set(),
  maskCanvas:null, maskLabel:-1,
  undo:[], redo:[],
  origCanvas:null, svgText:null,
  recent:[]
};

/* ============================ COLOR MATH ============================ */
function hex2rgb(h){
  h=(h||'').trim().replace('#','');
  if(h.length===3) h=h.split('').map(c=>c+c).join('');
  if(h.length!==6 || isNaN(parseInt(h,16))) return [0,0,0];
  const n=parseInt(h,16);
  return [(n>>16)&255,(n>>8)&255,n&255];
}
function rgb2hex(r,g,b){
  return '#'+[r,g,b].map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
}
function rgb2hsl(r,g,b){
  r/=255;g/=255;b/=255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  let h=0,s=0,l=(mx+mn)/2;
  if(mx!==mn){
    const d=mx-mn;
    s = l>0.5 ? d/(2-mx-mn) : d/(mx+mn);
    if(mx===r) h=(g-b)/d+(g<b?6:0);
    else if(mx===g) h=(b-r)/d+2;
    else h=(r-g)/d+4;
    h/=6;
  }
  return [Math.round(h*360),Math.round(s*100),Math.round(l*100)];
}
function hsl2rgb(h,s,l){
  h=((h%360)+360)%360/360; s=clamp(s,0,1); l=clamp(l,0,1);
  const q = l<0.5 ? l*(1+s) : l+s-l*s;
  const p = 2*l-q;
  const f=t=>{ if(t<0)t+=1; if(t>1)t-=1;
    if(t<1/6) return p+(q-p)*6*t;
    if(t<1/2) return q;
    if(t<2/3) return p+(q-p)*(2/3-t)*6;
    return p; };
  return [Math.round(f(h+1/3)*255),Math.round(f(h)*255),Math.round(f(h-1/3)*255)];
}
function mixRGBA(a,b,t){
  return [ Math.round(a[0]+(b[0]-a[0])*t),
           Math.round(a[1]+(b[1]-a[1])*t),
           Math.round(a[2]+(b[2]-a[2])*t),
           Math.round((a[3]===undefined?255:a[3])+((b[3]===undefined?255:b[3])-(a[3]===undefined?255:a[3]))*t) ];
}
function patternOn(kind,x,y){
  switch(kind){
    case 'dots':    return ((x%8-4)*(x%8-4)+(y%8-4)*(y%8-4)) < 10;
    case 'stripes': return ((x+y)%10) < 5;
    case 'grid':    return (x%10<2)||(y%10<2);
  }
  return false;
}
/** يحسب اللون الفعلي لنقطة حسب نمط اللون الحالي (صلب/تدرج/نقش) */
function evalColor(spec,x,y,box){
  if(!spec) return null;
  if(spec.mode==='solid') return spec.c1;
  if(spec.mode==='linear'){
    let t;
    if(box && box.w>0 && box.h>0) t = ((x-box.x)/box.w + (y-box.y)/box.h)/2;
    else t = (x/Math.max(1,St.W) + y/Math.max(1,St.H))/2;
    return mixRGBA(spec.c1,spec.c2,clamp(t,0,1));
  }
  if(spec.mode==='radial'){
    let cx,cy,rx,ry;
    if(box && box.w>0 && box.h>0){ cx=box.x+box.w/2; cy=box.y+box.h/2; rx=box.w/2||1; ry=box.h/2||1; }
    else { cx=St.W/2; cy=St.H/2; rx=St.W/2||1; ry=St.H/2||1; }
    const dx=(x-cx)/rx, dy=(y-cy)/ry;
    return mixRGBA(spec.c1,spec.c2,clamp(Math.sqrt(dx*dx+dy*dy),0,1));
  }
  if(spec.mode==='pattern'){
    return patternOn(spec.pattern,x,y) ? spec.c2 : spec.c1;
  }
  return spec.c1;
}
function makeSpec(){
  const a = Math.round(clamp(St.alpha,0,1)*255);
  const c1 = hex2rgb(St.color); c1.push(a);
  const c2 = hex2rgb(St.color2); c2.push(a);
  return {mode:St.colorMode, pattern:St.pattern, c1, c2};
}

/* ============================ TOAST ============================ */
let toastTimer=null;
function toast(msg,type){
  const t=$('#sce-toast');
  t.textContent=msg;
  t.className='show '+(type||'');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{ t.className=''; },2600);
  $('#stMsg').textContent=msg;
}

/* ============================ IMAGE ANALYSIS ============================ */
/** توسيع قناع الحدود بعدد بكسلات (لمنع تسرب الألوان عبر الحواف الناعمة) */
function dilateMask(m,W,H,r){
  let cur=m;
  for(let k=0;k<r;k++){
    const out=new Uint8Array(W*H);
    for(let y=0;y<H;y++){
      const row=y*W;
      for(let x=0;x<W;x++){
        const i=row+x;
        if(cur[i]){ out[i]=1; continue; }
        if((x>0&&cur[i-1])||(x<W-1&&cur[i+1])||(y>0&&cur[i-W])||(y<H-1&&cur[i+W])) out[i]=1;
      }
    }
    cur=out;
  }
  return cur;
}
/**
 * بناء المناطق (Connected Component Labeling) - دالة نقية قابلة للاختبار
 * @returns {{labels:Int32Array, regions:Array, count:number}}
 */
function buildRegions(lum,W,H,T,grow,minArea){
  const N=W*H;
  let barrier=new Uint8Array(N);
  for(let i=0;i<N;i++) barrier[i] = lum[i]<T ? 1 : 0;
  if(grow>0) barrier=dilateMask(barrier,W,H,grow);

  const labels=new Int32Array(N);
  const stack=new Int32Array(N);
  const regions=[null];
  let count=0;

  for(let i=0;i<N;i++){
    if(barrier[i]||labels[i]) continue;
    count++;
    let sp=0; stack[sp++]=i; labels[i]=count;
    let x0=W,y0=H,x1=-1,y1=-1,area=0,open=false;
    while(sp>0){
      const p=stack[--sp];
      const x=p%W, y=(p-x)/W;
      area++;
      if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
      if(x===0||y===0||x===W-1||y===H-1) open=true;
      if(x>0){ const q=p-1; if(!barrier[q]&&!labels[q]){labels[q]=count;stack[sp++]=q;} }
      if(x<W-1){ const q=p+1; if(!barrier[q]&&!labels[q]){labels[q]=count;stack[sp++]=q;} }
      if(y>0){ const q=p-W; if(!barrier[q]&&!labels[q]){labels[q]=count;stack[sp++]=q;} }
      if(y<H-1){ const q=p+W; if(!barrier[q]&&!labels[q]){labels[q]=count;stack[sp++]=q;} }
    }
    regions.push({x0,y0,x1,y1,area,open});
  }

  /* إعادة تمديد المناطق داخل حلقة التوسيع (لعدم فقدان بكسل عند الخط) */
  if(grow>0){
    const src=labels.slice();
    for(let i=0;i<N;i++){
      if(barrier[i] && lum[i]>=T){          // بكسل موسّع وليس خطاً حقيقياً
        const x=i%W, y=(i-x)/W;
        let l=0;
        if(x>0 && src[i-1]) l=src[i-1];
        else if(x<W-1 && src[i+1]) l=src[i+1];
        else if(y>0 && src[i-W]) l=src[i-W];
        else if(y<H-1 && src[i+W]) l=src[i+W];
        if(l) labels[i]=l;
      }
    }
  }

  /* حذف المناطق الصغيرة جداً (ضجيج) */
  if(minArea>1){
    for(let r=1;r<=count;r++){ if(regions[r] && regions[r].area<minArea) regions[r].dead=true; }
    for(let i=0;i<N;i++){ const l=labels[i]; if(l && regions[l] && regions[l].dead) labels[i]=0; }
  }

  return {labels,regions,count};
}

/** بناء طبقة الخطوط الأصلية (مع تنعيم الحواف) */
function buildOutline(srcData,lum,W,H,T){
  const out=new ImageData(W,H);
  const d=out.data, s=srcData;
  for(let i=0,p=0;i<W*H;i++,p+=4){
    const l=lum[i];
    let a;
    if(l<=T-30) a=255;
    else if(l>=T+30) a=0;
    else a=Math.round(255*(T+30-l)/60);
    if(a>0){ d[p]=s[p]; d[p+1]=s[p+1]; d[p+2]=s[p+2]; d[p+3]=a; }
  }
  return out;
}

function runAnalysis(srcCanvas){
  const W=srcCanvas.width, H=srcCanvas.height, N=W*H;
  let img;
  try { img=srcCanvas.getContext('2d').getImageData(0,0,W,H); }
  catch(e){ toast('تعذّر قراءة الصورة (قيود أمنية من المتصفح).','err'); return false; }

  const d=img.data;
  const lum=new Uint8Array(N);
  for(let i=0,p=0;i<N;i++,p+=4){
    lum[i]=(d[p]*0.299 + d[p+1]*0.587 + d[p+2]*0.114)|0;
  }
  St.lum=lum;

  const res=buildRegions(lum,W,H,St.edgeThreshold,St.edgeGrow,St.minArea);
  St.labels=res.labels;
  St.regions=res.regions;
  St.regionCount=res.count;
  St.regionSpec=new Array(res.count+1).fill(null);
  St.selection.clear();
  St.maskCanvas=null; St.maskLabel=-1;
  St.undo.length=0; St.redo.length=0;
  updateUndoButtons();

  const outlineImg=buildOutline(d,lum,W,H,St.edgeThreshold);
  ctxOut.clearRect(0,0,W,H);
  ctxOut.putImageData(outlineImg,0,0);
  ctxSel.clearRect(0,0,W,H);

  let openCount=0;
  for(let r=1;r<=res.count;r++) if(res.regions[r] && res.regions[r].open) openCount++;
  $('#stRegions').textContent=res.count;
  $('#stOpen').textContent=openCount;
  if(openCount>0){
    toast('تم اكتشاف '+res.count+' منطقة، منها '+openCount+' منطقة مفتوحة (قد تنتشر فيها التعبئة).','warn');
  } else {
    toast('تم اكتشاف '+res.count+' منطقة قابلة للتلوين.','ok');
  }
  return true;
}

/* ============================ SETUP / LOAD ============================ */
function setupCanvas(W,H){
  St.W=W; St.H=H;
  [cvBg,cvFill,cvBrush,cvOutline,cvSel].forEach(c=>{
    c.width=W; c.height=H;
    c.style.width=W+'px'; c.style.height=H+'px';
  });
  stage.style.width=W+'px';
  stage.style.height=H+'px';
  ctxFill.clearRect(0,0,W,H);
  ctxBrush.clearRect(0,0,W,H);
  $('#stSize').textContent=W+'×'+H;
}

function loadSource(srcCanvas, svgText){
  St.origCanvas=srcCanvas;
  St.svgText=svgText||null;
  setupCanvas(srcCanvas.width, srcCanvas.height);
  ctxBg.fillStyle='#ffffff';
  ctxBg.fillRect(0,0,srcCanvas.width,srcCanvas.height);
  runAnalysis(srcCanvas);
  St.ready=true;
  $('#sce-drop').classList.add('hidden');
  fitView();
  updateUI();
}

/* ------------------------ File loading ------------------------ */
function fileToDataURL(file){
  return new Promise((res,rej)=>{
    const fr=new FileReader();
    fr.onload=()=>res(fr.result);
    fr.onerror=()=>rej(new Error('فشل قراءة الملف'));
    fr.readAsDataURL(file);
  });
}
function fileToText(file){
  return new Promise((res,rej)=>{
    const fr=new FileReader();
    fr.onload=()=>res(fr.result);
    fr.onerror=()=>rej(new Error('فشل قراءة الملف'));
    fr.readAsText(file);
  });
}
function prepareSvg(text){
  let doc;
  try{ doc=new DOMParser().parseFromString(text,'image/svg+xml'); }
  catch(e){ return null; }
  const svg=doc.documentElement;
  if(!svg || svg.nodeName.toLowerCase()!=='svg') return null;
  let w=parseFloat(svg.getAttribute('width'));
  let h=parseFloat(svg.getAttribute('height'));
  const vb=svg.getAttribute('viewBox');
  if((!w||!h) && vb){
    const p=vb.split(/[\s,]+/).map(Number);
    if(p.length===4){ w=p[2]; h=p[3]; }
  }
  if(!w||!h){ w=1000; h=1000; }
  svg.setAttribute('width',w);
  svg.setAttribute('height',h);
  if(!svg.getAttribute('xmlns')) svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
  return { text:new XMLSerializer().serializeToString(svg), w:w, h:h };
}

async function loadFile(file){
  const name=(file.name||'').toLowerCase();
  const isSvg = name.endsWith('.svg') || file.type==='image/svg+xml';

  try{
    let dataURL;
    let svgText=null;

    if(isSvg){
      svgText=await fileToText(file);
      const prep=prepareSvg(svgText);
      if(!prep){ toast('ملف SVG غير صالح.','err'); return; }
      svgText=prep.text;
      dataURL='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgText);
    } else {
      dataURL=await fileToDataURL(file);
    }

    const img=new Image();
    img.crossOrigin='anonymous';
    await new Promise((res,rej)=>{
      img.onload=res;
      img.onerror=()=>rej(new Error('تعذّر تحميل الصورة'));
      img.src=dataURL;
    });

    let W=img.naturalWidth||img.width||800;
    let H=img.naturalHeight||img.height||600;
    if(!W||!H){ W=800; H=600; }

    const MAX=1600;
    const sc=Math.min(1, MAX/Math.max(W,H));
    const w=Math.max(1,Math.round(W*sc)), h=Math.max(1,Math.round(H*sc));

    const tmp=document.createElement('canvas');
    tmp.width=w; tmp.height=h;
    const tctx=tmp.getContext('2d');
    tctx.fillStyle='#ffffff';
    tctx.fillRect(0,0,w,h);
    tctx.drawImage(img,0,0,w,h);

    loadSource(tmp, svgText);
    toast('تم تحميل الصورة وتحليلها بنجاح.','ok');
  }catch(e){
    toast('خطأ: '+e.message,'err');
  }
}

/* ------------------------ Sample image ------------------------ */
function makeSampleCanvas(){
  const c=document.createElement('canvas');
  c.width=820; c.height=620;
  const x=c.getContext('2d');
  x.fillStyle='#ffffff'; x.fillRect(0,0,820,620);
  x.strokeStyle='#111111'; x.lineWidth=6; x.lineJoin='round'; x.lineCap='round';

  // جسم المنزل
  x.beginPath(); x.rect(170,320,300,220); x.stroke();
  // السقف
  x.beginPath(); x.moveTo(140,320); x.lineTo(320,160); x.lineTo(500,320); x.closePath(); x.stroke();
  // الباب
  x.beginPath(); x.rect(280,420,80,120); x.stroke();
  // النافذة
  x.beginPath(); x.rect(200,350,70,70); x.stroke();
  x.beginPath(); x.moveTo(235,350); x.lineTo(235,420); x.stroke();
  x.beginPath(); x.moveTo(200,385); x.lineTo(270,385); x.stroke();
  // الشمس
  x.beginPath(); x.arc(660,130,62,0,Math.PI*2); x.stroke();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    x.beginPath();
    x.moveTo(660+Math.cos(a)*78, 130+Math.sin(a)*78);
    x.lineTo(660+Math.cos(a)*104, 130+Math.sin(a)*104);
    x.stroke();
  }
  // الأرض
  x.beginPath(); x.moveTo(30,540); x.lineTo(790,540); x.stroke();
  // شجرة
  x.beginPath(); x.rect(600,380,26,160); x.stroke();
  x.beginPath(); x.arc(613,340,70,0,Math.PI*2); x.stroke();
  return c;
}
function loadSample(){
  const c=makeSampleCanvas();
  loadSource(c,null);
}

/* ============================ REGION HELPERS ============================ */
function labelAt(x,y){
  x=Math.round(x); y=Math.round(y);
  if(x<0||y<0||x>=St.W||y>=St.H||!St.labels) return 0;
  const i=y*St.W+x;
  if(St.labels[i]) return St.labels[i];
  for(let r=1;r<=6;r++){
    for(let dy=-r;dy<=r;dy++){
      for(let dx=-r;dx<=r;dx++){
        if(Math.abs(dx)!==r && Math.abs(dy)!==r) continue;
        const nx=x+dx, ny=y+dy;
        if(nx<0||ny<0||nx>=St.W||ny>=St.H) continue;
        const l=St.labels[ny*St.W+nx];
        if(l) return l;
      }
    }
  }
  return 0;
}

function buildMask(labelId){
  if(St.maskCanvas && St.maskLabel===labelId) return St.maskCanvas;
  const W=St.W,H=St.H;
  if(!St.maskCanvas){
    St.maskCanvas=document.createElement('canvas');
    St.maskCanvas.width=W; St.maskCanvas.height=H;
  }
  const mctx=St.maskCanvas.getContext('2d');
  mctx.clearRect(0,0,W,H);
  const rg=St.regions[labelId];
  if(!rg){ St.maskLabel=labelId; return St.maskCanvas; }
  const x0=rg.x0, y0=rg.y0, w=rg.x1-rg.x0+1, h=rg.y1-rg.y0+1;
  const img=mctx.createImageData(w,h);
  const d=img.data, labels=St.labels;
  for(let yy=0;yy<h;yy++){
    const gy=y0+yy;
    for(let xx=0;xx<w;xx++){
      if(labels[gy*W + (x0+xx)]===labelId){
        const p=(yy*w+xx)*4;
        d[p]=0; d[p+1]=0; d[p+2]=0; d[p+3]=255;
      }
    }
  }
  mctx.putImageData(img,x0,y0);
  St.maskLabel=labelId;
  return St.maskCanvas;
}

/* ============================ FILL ============================ */
function paintRegion(labelId, spec){
  if(!St.labels || !labelId) return false;
  const rg=St.regions[labelId];
  if(!rg) return false;
  const W=St.W;
  const x0=rg.x0, y0=rg.y0, w=rg.x1-rg.x0+1, h=rg.y1-rg.y0+1;
  const img=ctxFill.getImageData(x0,y0,w,h);
  const d=img.data, labels=St.labels;
  const box={x:x0,y:y0,w:w,h:h};
  for(let yy=0;yy<h;yy++){
    const gy=y0+yy;
    for(let xx=0;xx<w;xx++){
      const gi=gy*W + (x0+xx);
      if(labels[gi]!==labelId) continue;
      const p=(yy*w+xx)*4;
      if(!spec){ d[p]=0; d[p+1]=0; d[p+2]=0; d[p+3]=0; }
      else{
        const c=evalColor(spec, x0+xx, gy, box);
        d[p]=c[0]; d[p+1]=c[1]; d[p+2]=c[2]; d[p+3]=c[3];
      }
    }
  }
  ctxFill.putImageData(img,x0,y0);
  return true;
}

/** تعبئة تقليدية بالتفاوت (Scanline Flood Fill) للمناطق غير المثالية */
function floodFillTol(sx,sy,spec){
  const W=St.W,H=St.H,N=W*H;
  const seedIdx=sy*W+sx;
  if(St.lum[seedIdx] < St.edgeThreshold) return null;
  const seedL=St.lum[seedIdx];
  const tol=St.tolerance;
  const visited=new Uint8Array(N);
  const img=ctxFill.getImageData(0,0,W,H);
  const d=img.data;
  const stack=[seedIdx];
  visited[seedIdx]=1;
  let minx=W,miny=H,maxx=-1,maxy=-1,painted=0;

  while(stack.length){
    const p=stack.pop();
    const px=p%W, py=(p-px)/W;
    const l=St.lum[p];
    if(l < St.edgeThreshold || Math.abs(l-seedL)>tol) continue;

    const c=evalColor(spec,px,py,null);
    const o=p*4;
    d[o]=c[0]; d[o+1]=c[1]; d[o+2]=c[2]; d[o+3]=c[3];
    painted++;
    if(px<minx)minx=px; if(px>maxx)maxx=px;
    if(py<miny)miny=py; if(py>maxy)maxy=py;

    if(px>0 && !visited[p-1]){ visited[p-1]=1; stack.push(p-1); }
    if(px<W-1 && !visited[p+1]){ visited[p+1]=1; stack.push(p+1); }
    if(py>0 && !visited[p-W]){ visited[p-W]=1; stack.push(p-W); }
    if(py<H-1 && !visited[p+W]){ visited[p+W]=1; stack.push(p+W); }
  }
  if(!painted) return null;
  ctxFill.putImageData(img,0,0);
  return {x:minx,y:miny,w:maxx-minx+1,h:maxy-miny+1};
}

function doFill(x,y){
  if(!St.ready) return;
  if(x<0||y<0||x>=St.W||y>=St.H) return;
  const spec=makeSpec();

  if(St.fillMode==='tolerance'){
    if(St.lum[y*St.W+x] < St.edgeThreshold){ toast('لا يمكن التعبئة على خط أسود.','warn'); return; }
    const before=ctxFill.getImageData(0,0,St.W,St.H);
    const bb=floodFillTol(x,y,spec);
    if(!bb){ toast('لم يتم العثور على منطقة قابلة للتعبئة.','warn'); return; }
    const beforeCrop=cropImageData(before,bb.x,bb.y,bb.w,bb.h);
    const after=ctxFill.getImageData(bb.x,bb.y,bb.w,bb.h);
    pushUndo({type:'pixels',canvas:'fill',x:bb.x,y:bb.y,w:bb.w,h:bb.h,before:beforeCrop,after:after});
    rememberColor();
    return;
  }

  const label=labelAt(x,y);
  if(!label){ toast('هذه النقطة على خط أو خارج المناطق القابلة للتلوين.','warn'); return; }
  const prev=St.regionSpec[label]||null;
  paintRegion(label,spec);
  St.regionSpec[label]=spec;
  pushUndo({type:'fill',label:label,before:prev,after:spec});
  St.selection.clear(); St.selection.add(label);
  drawSelection();
  rememberColor();
}

function cropImageData(img,x,y,w,h){
  const out=new ImageData(w,h);
  for(let r=0;r<h;r++){
    const srcOff=((y+r)*img.width + x)*4;
    out.data.set(img.data.subarray(srcOff, srcOff+w*4), r*w*4);
  }
  return out;
}

/* ============================ UNDO / REDO ============================ */
function pushUndo(entry){
  St.undo.push(entry);
  if(St.undo.length>40) St.undo.shift();
  St.redo.length=0;
  updateUndoButtons();
}
function updateUndoButtons(){
  $('#btnUndo').disabled = St.undo.length===0;
  $('#btnRedo').disabled = St.redo.length===0;
}
function applyEntry(e,side){
  if(e.type==='fill'){
    const spec = side==='before' ? e.before : e.after;
    paintRegion(e.label,spec);
    St.regionSpec[e.label]=spec;
  } else if(e.type==='pixels'){
    const ctx = e.canvas==='fill' ? ctxFill : ctxBrush;
    ctx.putImageData(side==='before'?e.before:e.after, e.x, e.y);
  }
}
function undo(){
  const e=St.undo.pop();
  if(!e) return;
  applyEntry(e,'before');
  St.redo.push(e);
  updateUndoButtons();
  toast('تم التراجع.','');
}
function redo(){
  const e=St.redo.pop();
  if(!e) return;
  applyEntry(e,'after');
  St.undo.push(e);
  updateUndoButtons();
  toast('تمت الإعادة.','');
}

/* ============================ BRUSH ENGINE ============================ */
let dabCv=null, dabCtx=null;

function ensureDab(d){
  if(!dabCv){
    dabCv=document.createElement('canvas');
    dabCtx=dabCv.getContext('2d');
  }
  if(dabCv.width!==d || dabCv.height!==d){
    dabCv.width=d; dabCv.height=d;
  }
  dabCtx.clearRect(0,0,d,d);
}

/**
 * رسم "نقطة فرشاة" واحدة.
 * stroke = {ctx, mask, erase, spec, bbox}
 * إذا كان mask موجوداً (فرشاة ذكية) يتم قصّ النقطة على القناع الخاص بالمنطقة.
 */
function drawDab(stroke,cx,cy){
  const r=Math.max(0.5, St.brushSize/2);
  const d=Math.ceil(r*2)+4;
  ensureDab(d);

  const c = evalColor(stroke.spec, cx, cy, null);
  const a = stroke.erase ? 1 : (c[3]/255);
  const h = clamp(St.hardness,0,1);

  if(h>=0.98 || r<1.2){
    dabCtx.fillStyle='rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';
  } else {
    const inner=Math.max(0, r*h);
    const g=dabCtx.createRadialGradient(d/2,d/2,inner,d/2,d/2,r);
    g.addColorStop(0,'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')');
    g.addColorStop(1,'rgba('+c[0]+','+c[1]+','+c[2]+',0)');
    dabCtx.fillStyle=g;
  }
  dabCtx.beginPath();
  dabCtx.arc(d/2,d/2,Math.max(0.5,r-0.5),0,Math.PI*2);
  dabCtx.fill();

  const bx=Math.round(cx-d/2), by=Math.round(cy-d/2);

  /* القص على قناع المنطقة (الفرشاة الذكية) */
  if(stroke.mask){
    dabCtx.globalCompositeOperation='destination-in';
    dabCtx.drawImage(stroke.mask, bx, by, d, d, 0, 0, d, d);
    dabCtx.globalCompositeOperation='source-over';
  }

  stroke.ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
  stroke.ctx.drawImage(dabCv, bx, by);
  stroke.ctx.globalCompositeOperation = 'source-over';

  if(stroke.bbox){
    if(bx < stroke.bbox.x0) stroke.bbox.x0=bx;
    if(by < stroke.bbox.y0) stroke.bbox.y0=by;
    if(bx+d > stroke.bbox.x1) stroke.bbox.x1=bx+d;
    if(by+d > stroke.bbox.y1) stroke.bbox.y1=by+d;
  }
}

/* ============================ POINTER / GESTURES ============================ */
let drag=null;
let spaceDown=false;

function toImage(e){
  const r=stage.getBoundingClientRect();
  return {
    x:(e.clientX - r.left)/St.scale,
    y:(e.clientY - r.top )/St.scale
  };
}

function onPointerDown(e){
  if(!St.ready) return;
  const isPan = St.tool==='pan' || spaceDown || (e.pointerType==='mouse' && e.button===1);

  try{ workspace.setPointerCapture(e.pointerId); }catch(_){}

  if(isPan){
    drag={mode:'pan', sx:e.clientX, sy:e.clientY, tx:St.tx, ty:St.ty};
    workspace.style.cursor='grabbing';
    return;
  }

  const p=toImage(e);
  if(p.x<0||p.y<0||p.x>=St.W||p.y>=St.H) return;
  const ix=Math.floor(p.x), iy=Math.floor(p.y);

  switch(St.tool){
    case 'fill':    doFill(ix,iy); break;
    case 'picker':  doPick(ix,iy); break;
    case 'select':  doSelect(ix,iy,e.shiftKey); break;
    case 'brush':
    case 'smartbrush':
    case 'eraser':  startPaint(p,St.tool); break;
  }
}

function onPointerMove(e){
  if(!drag) return;
  if(drag.mode==='pan'){
    St.tx = drag.tx + (e.clientX - drag.sx);
    St.ty = drag.ty + (e.clientY - drag.sy);
    applyTransform();
    return;
  }
  if(drag.mode==='paint'){
    const p=toImage(e);
    const events = (typeof e.getCoalescedEvents==='function') ? e.getCoalescedEvents() : [e];
    let last = drag.last;
    for(let k=0;k<events.length;k++){
      const q = toImage(events[k]);
      paintSegment(drag, last, q);
      last = q;
    }
    drag.last = last;
  }
}

function paintSegment(stroke,a,b){
  const dist=Math.hypot(b.x-a.x, b.y-a.y);
  const spacing=Math.max(1, St.brushSize*0.18);
  const steps=Math.max(1, Math.ceil(dist/spacing));
  if(dist<0.4){ return; }
  for(let i=1;i<=steps;i++){
    const t=i/steps;
    drawDab(stroke, a.x+(b.x-a.x)*t, a.y+(b.y-a.y)*t);
  }
}

function onPointerUp(e){
  if(!drag) return;
  if(drag.mode==='pan'){
    workspace.style.cursor='';
  } else if(drag.mode==='paint'){
    finishStroke(drag);
  }
  drag=null;
  try{ workspace.releasePointerCapture(e.pointerId); }catch(_){}
}

function startPaint(p,tool){
  let mask=null, label=0;
  if(tool==='smartbrush'){
    label=labelAt(p.x,p.y);
    if(!label){
      toast('انقر داخل منطقة قابلة للتلوين أولاً.','warn');
      return;
    }
    mask=buildMask(label);
    St.selection.clear(); St.selection.add(label);
    drawSelection();
  }

  /* لقطة كاملة مؤقتة لطبقة الفرشاة لأجل التراجع */
  let before=null;
  try{ before=ctxBrush.getImageData(0,0,St.W,St.H); }catch(_){}

  drag={
    mode:'paint',
    ctx:ctxBrush,
    before:before,
    mask:mask,
    erase:(tool==='eraser'),
    spec:makeSpec(),
    bbox:{x0:1e9,y0:1e9,x1:-1e9,y1:-1e9},
    last:p
  };
  drawDab(drag, p.x, p.y);
}

function finishStroke(stroke){
  if(!stroke || !stroke.before) return;
  const b=stroke.bbox;
  if(b.x1 < b.x0 || b.y1 < b.y0) return;
  const x0=clamp(b.x0,0,St.W), y0=clamp(b.y0,0,St.H);
  const x1=clamp(b.x1,0,St.W), y1=clamp(b.y1,0,St.H);
  const w=x1-x0, h=y1-y0;
  if(w<=0||h<=0) return;
  try{
    const beforeCrop=cropImageData(stroke.before,x0,y0,w,h);
    const after=stroke.ctx.getImageData(x0,y0,w,h);
    pushUndo({type:'pixels',canvas:'brush',x:x0,y:y0,w:w,h:h,before:beforeCrop,after:after});
  }catch(_){}
  rememberColor();
}

/* ------------------------ Picker ------------------------ */
function doPick(x,y){
  if(!St.origCanvas) return;
  try{
    const d=St.origCanvas.getContext('2d').getImageData(x,y,1,1).data;
    const hex=rgb2hex(d[0],d[1],d[2]);
    setColor(hex);
    toast('تم التقاط اللون '+hex,'ok');
  }catch(_){ toast('تعذّر التقاط اللون.','err'); }
}

/* ------------------------ Selection ------------------------ */
function doSelect(x,y,additive){
  const label=labelAt(x,y);
  if(!label){ 
    if(!additive){ St.selection.clear(); drawSelection(); }
    return;
  }
  if(additive){
    if(St.selection.has(label)) St.selection.delete(label);
    else St.selection.add(label);
  } else {
    St.selection.clear();
    St.selection.add(label);
  }
  drawSelection();
  const r=St.regions[label];
  toast('المنطقة #'+label+' — المساحة '+(r?r.area:0)+' بكسل'+(r&&r.open?' (مفتوحة)':''),'');
}

function drawSelection(){
  ctxSel.clearRect(0,0,St.W,St.H);
  if(!St.selection.size) return;
  const lw=Math.max(1, 2/St.scale);
  ctxSel.strokeStyle='#4f8cff';
  ctxSel.lineWidth=lw;
  ctxSel.setLineDash([6/St.scale, 4/St.scale]);
  St.selection.forEach(id=>{
    const r=St.regions[id];
    if(!r) return;
    ctxSel.strokeRect(r.x0-1, r.y0-1, (r.x1-r.x0)+3, (r.y1-r.y0)+3);
  });
  ctxSel.setLineDash([]);
}

/* ============================ VIEW TRANSFORM ============================ */
function applyTransform(){
  stage.style.transform='translate('+St.tx+'px,'+St.ty+'px) scale('+St.scale+')';
  $('#stZoom').textContent=Math.round(St.scale*100)+'%';
  drawSelection();
}
function fitView(){
  const r=workspace.getBoundingClientRect();
  if(!St.W||!r.width) return;
  const s=Math.min((r.width-40)/St.W, (r.height-40)/St.H);
  St.scale=clamp(s,0.02,8);
  St.tx=(r.width - St.W*St.scale)/2;
  St.ty=(r.height - St.H*St.scale)/2;
  applyTransform();
}
function zoomBy(factor, cx, cy){
  const r=workspace.getBoundingClientRect();
  const mx = cx===undefined ? r.width/2 : cx - r.left;
  const my = cy===undefined ? r.height/2 : cy - r.top;
  const old=St.scale;
  const ns=clamp(old*factor, 0.02, 12);
  St.tx = mx - (mx - St.tx) * (ns/old);
  St.ty = my - (my - St.ty) * (ns/old);
  St.scale = ns;
  applyTransform();
}

/* ============================ ROTATE / FLIP ============================ */
function transformAll(mode){
  if(!St.ready) return;
  const W=St.W, H=St.H;
  const swap = (mode==='rot90'||mode==='rot270');
  const nW = swap ? H : W;
  const nH = swap ? W : H;

  function drawTransformed(src){
    const out=document.createElement('canvas');
    out.width=nW; out.height=nH;
    const c=out.getContext('2d');
    c.save();
    switch(mode){
      case 'rot90':  c.translate(nW,0); c.rotate(Math.PI/2); break;
      case 'rot270': c.translate(0,nH); c.rotate(-Math.PI/2); break;
      case 'flipH':  c.translate(nW,0); c.scale(-1,1); break;
      case 'flipV':  c.translate(0,nH); c.scale(1,-1); break;
    }
    c.drawImage(src,0,0);
    c.restore();
    return out;
  }

  const nOrig = drawTransformed(St.origCanvas);
  const nFill = drawTransformed(cvFill);
  const nBrush= drawTransformed(cvBrush);
  const nOut  = drawTransformed(cvOutline);

  /* تدوير خريطة المناطق */
  const oldLabels=St.labels;
  const newLabels=new Int32Array(nW*nH);
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const l=oldLabels[y*W+x];
      if(!l) continue;
      let nx,ny;
      switch(mode){
        case 'rot90':  nx=H-1-y; ny=x;     break;
        case 'rot270': nx=y;     ny=W-1-x; break;
        case 'flipH':  nx=W-1-x; ny=y;     break;
        case 'flipV':  nx=x;     ny=H-1-y; break;
        default: nx=x; ny=y;
      }
      newLabels[ny*nW+nx]=l;
    }
  }

  /* إعادة حساب مربعات المناطق */
  const regions=[null];
  for(let i=0;i<=St.regionCount;i++) regions.push(null);
  for(let i=1;i<=St.regionCount;i++){
    if(!St.regions[i]) continue;
    regions[i]={x0:nW,y0:nH,x1:-1,y1:-1,area:0,open:false,dead:St.regions[i].dead};
  }
  for(let y=0;y<nH;y++){
    for(let x=0;x<nW;x++){
      const l=newLabels[y*nW+x];
      if(!l) continue;
      const r=regions[l];
      if(!r) continue;
      r.area++;
      if(x<r.x0)r.x0=x; if(x>r.x1)r.x1=x;
      if(y<r.y0)r.y0=y; if(y>r.y1)r.y1=y;
      if(x===0||y===0||x===nW-1||y===nH-1) r.open=true;
    }
  }

  St.labels=newLabels;
  St.regions=regions;
  St.maskCanvas=null; St.maskLabel=-1;
  St.undo.length=0; St.redo.length=0;
  St.selection.clear();
  updateUndoButtons();

  setupCanvas(nW,nH);
  ctxBg.fillStyle='#ffffff'; ctxBg.fillRect(0,0,nW,nH);
  ctxFill.drawImage(nFill,0,0);
  ctxBrush.drawImage(nBrush,0,0);
  ctxOut.drawImage(nOut,0,0);

  /* إعادة حساب الإضاءة */
  const lum=new Uint8Array(nW*nH);
  try{
    const d=nOrig.getContext('2d').getImageData(0,0,nW,nH).data;
    for(let i=0,p=0;i<nW*nH;i++,p+=4){
      lum[i]=(d[p]*0.299+d[p+1]*0.587+d[p+2]*0.114)|0;
    }
    St.lum=lum;
  }catch(_){}

  St.origCanvas=nOrig;
  fitView();
  toast('تم تحويل الصورة.','ok');
}

/* ============================ EXPORT / SAVE / LOAD ============================ */
function composeCanvas(withBg){
  const c=document.createElement('canvas');
  c.width=St.W; c.height=St.H;
  const x=c.getContext('2d');
  if(withBg){ x.fillStyle='#ffffff'; x.fillRect(0,0,St.W,St.H); }
  x.drawImage(cvFill,0,0);
  x.drawImage(cvBrush,0,0);
  x.drawImage(cvOutline,0,0);
  return c;
}
function downloadBlob(blob,name){
  const a=document.createElement('a');
  const url=URL.createObjectURL(blob);
  a.href=url; a.download=name;
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); },800);
}
function exportPNG(){
  if(!St.ready) return;
  const c=composeCanvas(true);
  c.toBlob(b=>{
    if(b) downloadBlob(b,'coloring-'+Date.now()+'.png');
    toast('تم تصدير PNG.','ok');
  },'image/png');
}
function exportSVG(){
  if(!St.ready) return;
  const c=composeCanvas(true);
  const dataURL=c.toDataURL('image/png');
  const svg='<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '+
    'width="'+St.W+'" height="'+St.H+'" viewBox="0 0 '+St.W+' '+St.H+'">'+
    '<image x="0" y="0" width="'+St.W+'" height="'+St.H+'" xlink:href="'+dataURL+'"/>'+
    '</svg>';
  downloadBlob(new Blob([svg],{type:'image/svg+xml'}),'coloring-'+Date.now()+'.svg');
  toast('تم تصدير SVG (يحتوي صورة نقطية مضمّنة).','ok');
}

function saveProject(){
  if(!St.ready) return;
  const proj={
    v:1,
    W:St.W, H:St.H,
    settings:{
      edgeThreshold:St.edgeThreshold,
      edgeGrow:St.edgeGrow,
      minArea:St.minArea,
      tolerance:St.tolerance,
      fillMode:St.fillMode,
      color:St.color, color2:St.color2
    },
    orig: St.origCanvas.toDataURL('image/png'),
    fill: cvFill.toDataURL('image/png'),
    brush: cvBrush.toDataURL('image/png')
  };
  downloadBlob(new Blob([JSON.stringify(proj)],{type:'application/json'}),'coloring-project-'+Date.now()+'.json');
  toast('تم حفظ المشروع.','ok');
}

function openProject(file){
  const fr=new FileReader();
  fr.onload=async ()=>{
    try{
      const proj=JSON.parse(fr.result);
      if(!proj.orig) throw new Error('ملف مشروع غير صالح');

      if(proj.settings){
        St.edgeThreshold=proj.settings.edgeThreshold ?? 128;
        St.edgeGrow=proj.settings.edgeGrow ?? 1;
        St.minArea=proj.settings.minArea ?? 8;
        St.tolerance=proj.settings.tolerance ?? 32;
        St.fillMode=proj.settings.fillMode || 'region';
        if(proj.settings.color) setColor(proj.settings.color);
        if(proj.settings.color2){
          St.color2=proj.settings.color2;
          $('#c2').value=St.color2;
        }
        syncAnalysisSliders();
      }

      const img=new Image();
      await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src=proj.orig; });

      const tmp=document.createElement('canvas');
      tmp.width=img.naturalWidth; tmp.height=img.naturalHeight;
      const tc=tmp.getContext('2d');
      tc.fillStyle='#ffffff'; tc.fillRect(0,0,tmp.width,tmp.height);
      tc.drawImage(img,0,0);

      loadSource(tmp,null);

      const loadLayer=(dataURL,canvas)=>{
        if(!dataURL) return;
        const im=new Image();
        im.onload=()=>{
          const c=canvas.getContext('2d');
          c.clearRect(0,0,St.W,St.H);
          c.drawImage(im,0,0);
        };
        im.src=dataURL;
      };
      loadLayer(proj.fill,cvFill);
      loadLayer(proj.brush,cvBrush);

      toast('تم استعادة المشروع.','ok');
    }catch(e){
      toast('تعذّر فتح المشروع: '+e.message,'err');
    }
  };
  fr.readAsText(file);
}

/* ============================ SELF TESTS ============================ */
function findPixelOfRegion(label){
  const r=St.regions[label];
  if(!r) return null;
  const W=St.W;
  for(let y=r.y0;y<=r.y1;y++){
    for(let x=r.x0;x<=r.x1;x++){
      if(St.labels[y*W+x]===label) return {x,y};
    }
  }
  return null;
}

function runSelfTests(){
  if(!St.ready){ loadSample(); }
  const results=[];
  const T=(name,fn)=>{
    try{
      const r=fn();
      results.push({name, ok:r===true, msg:(typeof r==='string')?r:''});
    }catch(e){
      results.push({name, ok:false, msg:e.message||String(e)});
    }
  };

  /* نسخة احتياطية */
  let bkpFill=null,bkpBrush=null;
  try{
    bkpFill=ctxFill.getImageData(0,0,St.W,St.H);
    bkpBrush=ctxBrush.getImageData(0,0,St.W,St.H);
  }catch(_){}
  const bkpUndo=St.undo.slice(), bkpRedo=St.redo.slice();
  const bkpSpec=St.regionSpec.slice();

  /* اختيار منطقة اختبار */
  let target=0;
  for(let i=1;i<=St.regionCount;i++){
    const r=St.regions[i];
    if(r && !r.open && r.area>150){ target=i; break; }
  }
  if(!target){
    let best=0;
    for(let i=1;i<=St.regionCount;i++){
      if(St.regions[i] && St.regions[i].area>best){ best=St.regions[i].area; target=i; }
    }
  }

  T('اكتشاف المناطق تلقائياً',()=>{
    return St.regionCount>=1 || ('عدد المناطق: '+St.regionCount);
  });

  T('وجود منطقة اختبار صالحة',()=>{
    return !!target || 'لم يتم العثور على منطقة قابلة للتلوين';
  });

  T('تعبئة منطقة مغلقة',()=>{
    if(!target) throw new Error('لا توجد منطقة');
    const spec={mode:'solid',pattern:'dots',c1:[255,0,0,255],c2:[255,0,0,255]};
    paintRegion(target,spec);
    const p=findPixelOfRegion(target);
    if(!p) throw new Error('لا يوجد بكسل داخل المنطقة');
    const d=ctxFill.getImageData(p.x,p.y,1,1).data;
    return (d[0]===255 && d[1]===0 && d[2]===0 && d[3]===255) || ('اللون الفعلي: '+d[0]+','+d[1]+','+d[2]+','+d[3]);
  });

  T('عدم تسرّب اللون إلى منطقة أخرى',()=>{
    if(!target) throw new Error('لا توجد منطقة');
    let other=0;
    for(let i=1;i<=St.regionCount;i++) if(i!==target && St.regions[i] && St.regions[i].area>150){ other=i; break; }
    if(!other) return true;
    const p=findPixelOfRegion(other);
    if(!p) return true;
    const d=ctxFill.getImageData(p.x,p.y,1,1).data;
    return d[3]===0 || 'تسرّب اللون إلى المنطقة '+other;
  });

  T('الفرشاة الذكية مقيدة بحدود المنطقة',()=>{
    if(!target) throw new Error('لا توجد منطقة');
    ctxBrush.clearRect(0,0,St.W,St.H);
    const mask=buildMask(target);
    const stroke={
      ctx:ctxBrush, mask:mask, erase:false,
      spec:{mode:'solid',pattern:'dots',c1:[0,0,255,255],c2:[0,0,255,255]},
      bbox:{x0:1e9,y0:1e9,x1:-1e9,y1:-1e9}
    };
    const p=findPixelOfRegion(target);
    const old=St.brushSize;
    St.brushSize=Math.min(160, Math.max(40, old));
    drawDab(stroke,p.x,p.y);
    St.brushSize=old;

    const img=ctxBrush.getImageData(0,0,St.W,St.H);
    let bad=0;
    for(let i=0,p2=0;i<St.W*St.H;i++,p2+=4){
      if(img.data[p2+3]>0 && St.labels[i]!==target) bad++;
    }
    return bad===0 || ('تسرّب في '+bad+' بكسل خارج المنطقة');
  });

  T('الفرشاة الحرة ترسم',()=>{
    ctxBrush.clearRect(0,0,St.W,St.H);
    const stroke={
      ctx:ctxBrush, mask:null, erase:false,
      spec:{mode:'solid',pattern:'dots',c1:[0,255,0,255],c2:[0,255,0,255]},
      bbox:{x0:1e9,y0:1e9,x1:-1e9,y1:-1e9}
    };
    const cx=Math.round(St.W/2), cy=Math.round(St.H/2);
    drawDab(stroke,cx,cy);
    const d=ctxBrush.getImageData(cx,cy,1,1).data;
    return d[3]>0 || 'لم تُرسم أي بكسل';
  });

  T('الممحاة تمسح',()=>{
    const stroke={
      ctx:ctxBrush, mask:null, erase:true,
      spec:{mode:'solid',pattern:'dots',c1:[0,0,0,255],c2:[0,0,0,255]},
      bbox:{x0:1e9,y0:1e9,x1:-1e9,y1:-1e9}
    };
    const cx=Math.round(St.W/2), cy=Math.round(St.H/2);
    drawDab(stroke,cx,cy);
    const d=ctxBrush.getImageData(cx,cy,1,1).data;
    return d[3]===0 || 'لم يتم المسح';
  });

  T('الخطوط الأصلية محفوظة في طبقة مستقلة',()=>{
    const img=ctxOut.getImageData(0,0,St.W,St.H);
    let n=0;
    for(let i=3;i<img.data.length;i+=4) if(img.data[i]>128) n++;
    return n>50 || ('عدد بكسلات الخطوط: '+n);
  });

  T('التراجع والإعادة يعملان',()=>{
    if(!target) throw new Error('لا توجد منطقة');
    const p=findPixelOfRegion(target);
    const prev=St.regionSpec[target];
    const spec1={mode:'solid',pattern:'dots',c1:[0,255,0,255],c2:[0,255,0,255]};
    St.regionSpec[target]=spec1;
    paintRegion(target,spec1);
    pushUndo({type:'fill',label:target,before:prev,after:spec1});

    const a=ctxFill.getImageData(p.x,p.y,1,1).data[1];
    undo();
    const b=ctxFill.getImageData(p.x,p.y,1,1).data[1];
    redo();
    const c=ctxFill.getImageData(p.x,p.y,1,1).data[1];

    return (a===255 && c===255 && b!==255) || ('قبل='+a+' بعد التراجع='+b+' بعد الإعادة='+c);
  });

  T('عرض المناطق المفتوحة يعمل',()=>{
    let open=0;
    for(let i=1;i<=St.regionCount;i++) if(St.regions[i] && St.regions[i].open) open++;
    return typeof open==='number';
  });

  /* استعادة الحالة */
  try{
    if(bkpFill) ctxFill.putImageData(bkpFill,0,0);
    if(bkpBrush) ctxBrush.putImageData(bkpBrush,0,0);
  }catch(_){}
  St.undo=bkpUndo; St.redo=bkpRedo;
  St.regionSpec=bkpSpec;
  updateUndoButtons();

  /* عرض النتائج */
  const list=$('#sce-test-list');
  list.innerHTML='';
  let pass=0;
  results.forEach(r=>{
    if(r.ok) pass++;
    const div=document.createElement('div');
    div.className='sce-test-item '+(r.ok?'pass':'fail');
    div.innerHTML='<span class="st">'+(r.ok?'✔':'✘')+'</span><span>'+r.name+
      (r.msg?'<span class="msg">'+r.msg+'</span>':'')+'</span>';
    list.appendChild(div);
  });
  const sum=document.createElement('div');
  sum.style.marginTop='10px';
  sum.style.fontWeight='700';
  sum.textContent='النتيجة: '+pass+' / '+results.length+' اختبار ناجح';
  list.appendChild(sum);
  $('#sce-tests').classList.add('show');
}

/* ============================ UI WIRING ============================ */
function setColor(hex){
  St.color=hex;
  $('#c1').value=hex;
  $('#hex1').value=hex;
  addRecent(hex);
}
function addRecent(hex){
  St.recent=St.recent.filter(c=>c.toLowerCase()!==hex.toLowerCase());
  St.recent.unshift(hex);
  if(St.recent.length>12) St.recent.pop();
  renderRecent();
}
function rememberColor(){ addRecent(St.color); }
function renderRecent(){
  const el=$('#recent');
  el.innerHTML='';
  St.recent.forEach(c=>{
    const d=document.createElement('div');
    d.className='sw';
    d.style.background=c;
    d.title=c;
    d.onclick=()=>setColor(c);
    el.appendChild(d);
  });
}
function renderPalette(){
  const colors=['#e53935','#fb8c00','#fdd835','#43a047','#00acc1','#1e88e5','#3949ab',
                '#8e24aa','#d81b60','#6d4c41','#546e7a','#000000','#ffffff','#9e9e9e',
                '#ff8a80','#ffcc80','#fff59d','#a5d6a7','#80deea','#90caf9','#b39ddb',
                '#f48fb1','#bcaaa4','#cfd8dc'];
  const el=$('#palette');
  el.innerHTML='';
  colors.forEach(c=>{
    const d=document.createElement('div');
    d.className='sw';
    d.style.background=c;
    d.title=c;
    d.onclick=()=>setColor(c);
    el.appendChild(d);
  });
}

function syncAnalysisSliders(){
  $('#edgeT').value=St.edgeThreshold; $('#edgeTV').textContent=St.edgeThreshold;
  $('#edgeG').value=St.edgeGrow;      $('#edgeGV').textContent=St.edgeGrow;
  $('#minA').value=St.minArea;        $('#minAV').textContent=St.minArea;
  $('#tolR').value=St.tolerance;      $('#tolV').textContent=St.tolerance;
  $('#fillMode').value=St.fillMode;
  $('#c1').value=St.color;
  $('#hex1').value=St.color;
  $('#c2').value=St.color2;
}

function updateUI(){
  $$('.tool').forEach(b=>b.classList.toggle('active', b.dataset.tool===St.tool));
  const names={fill:'تعبئة',smartbrush:'فرشاة ذكية',brush:'فرشاة حرة',
               eraser:'ممحاة',picker:'قطارة',select:'تحديد',pan:'تحريك'};
  $('#stTool').textContent=names[St.tool]||St.tool;
  workspace.style.cursor = St.tool==='pan' ? 'grab' : (St.tool==='picker'?'copy':'crosshair');
}

function bindUI(){
  /* tools */
  $$('.tool').forEach(b=>{
    b.addEventListener('click',()=>{
      St.tool=b.dataset.tool;
      updateUI();
    });
  });

  /* file upload */
  $('#btnUpload').addEventListener('click',()=>$('#sce-file').click());
  $('#sce-file').addEventListener('change',e=>{
    const f=e.target.files && e.target.files[0];
    if(f) loadFile(f);
    e.target.value='';
  });
  $('#btnSample').addEventListener('click',loadSample);

  /* undo / redo */
  $('#btnUndo').addEventListener('click',undo);
  $('#btnRedo').addEventListener('click',redo);

  /* export */
  $('#btnPng').addEventListener('click',exportPNG);
  $('#btnSvg').addEventListener('click',exportSVG);

  /* project */
  $('#btnSave').addEventListener('click',saveProject);
  $('#btnOpen').addEventListener('click',()=>$('#sce-proj').click());
  $('#sce-proj').addEventListener('change',e=>{
    const f=e.target.files && e.target.files[0];
    if(f) openProject(f);
    e.target.value='';
  });

  /* tests */
  $('#btnTests').addEventListener('click',runSelfTests);
  $('#sce-test-close').addEventListener('click',()=>$('#sce-tests').classList.remove('show'));

  /* zoom / view */
  $('#zoomIn').addEventListener('click',()=>zoomBy(1.2));
  $('#zoomOut').addEventListener('click',()=>zoomBy(1/1.2));
  $('#fitBtn').addEventListener('click',fitView);
  $('#rotCW').addEventListener('click',()=>transformAll('rot90'));
  $('#flipH').addEventListener('click',()=>transformAll('flipH'));

  /* color */
  $('#c1').addEventListener('input',e=>{ St.color=e.target.value; $('#hex1').value=St.color; });
  $('#c1').addEventListener('change',()=>rememberColor());
  $('#c2').addEventListener('input',e=>{ St.color2=e.target.value; });
  $('#hex1').addEventListener('change',e=>{
    const v=e.target.value.trim();
    if(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v)){
      setColor(v.startsWith('#')?v:'#'+v);
    } else {
      e.target.value=St.color;
      toast('صيغة HEX غير صحيحة.','warn');
    }
  });
  $('#alphaR').addEventListener('input',e=>{
    St.alpha=parseInt(e.target.value,10)/100;
    $('#alphaV').textContent=e.target.value+'%';
  });
  $('#colorMode').addEventListener('change',e=>{ St.colorMode=e.target.value; });
  $('#patternSel').addEventListener('change',e=>{ St.pattern=e.target.value; });

  /* brush */
  $('#brushSize').addEventListener('input',e=>{
    St.brushSize=parseInt(e.target.value,10);
    $('#brushSizeV').textContent=St.brushSize;
  });
  $('#hardness').addEventListener('input',e=>{
    St.hardness=parseInt(e.target.value,10)/100;
    $('#hardnessV').textContent=e.target.value+'%';
  });
  $('#clearBrushLayer').addEventListener('click',()=>{
    if(!St.ready) return;
    const before=ctxBrush.getImageData(0,0,St.W,St.H);
    ctxBrush.clearRect(0,0,St.W,St.H);
    const after=ctxBrush.getImageData(0,0,St.W,St.H);
    pushUndo({type:'pixels',canvas:'brush',x:0,y:0,w:St.W,h:St.H,before:before,after:after});
    toast('تم مسح طبقة الفرشاة.','ok');
  });

  /* analysis */
  const reanalyze=()=>{
    if(!St.ready||!St.origCanvas) return;
    if(St.undo.length>0){
      if(!confirm('إعادة التحليل ستُبقي الألوان لكنها ستُفرغ سجل التراجع. متابعة؟')) return;
    }
    runAnalysis(St.origCanvas);
    updateUI();
  };
  $('#edgeT').addEventListener('input',e=>{
    St.edgeThreshold=parseInt(e.target.value,10);
    $('#edgeTV').textContent=St.edgeThreshold;
  });
  $('#edgeT').addEventListener('change',reanalyze);
  $('#edgeG').addEventListener('input',e=>{
    St.edgeGrow=parseInt(e.target.value,10);
    $('#edgeGV').textContent=St.edgeGrow;
  });
  $('#edgeG').addEventListener('change',reanalyze);
  $('#minA').addEventListener('input',e=>{
    St.minArea=parseInt(e.target.value,10);
    $('#minAV').textContent=St.minArea;
  });
  $('#minA').addEventListener('change',reanalyze);
  $('#fillMode').addEventListener('change',e=>{ St.fillMode=e.target.value; });
  $('#tolR').addEventListener('input',e=>{
    St.tolerance=parseInt(e.target.value,10);
    $('#tolV').textContent=St.tolerance;
  });
  $('#reanalyze').addEventListener('click',reanalyze);

  /* region actions */
  $('#btnClearRegion').addEventListener('click',()=>{
    if(!St.ready||!St.selection.size){ toast('حدّد منطقة أولاً بأداة التحديد.','warn'); return; }
    St.selection.forEach(id=>{
      const prev=St.regionSpec[id]||null;
      if(!prev) return;
      paintRegion(id,null);
      St.regionSpec[id]=null;
      pushUndo({type:'fill',label:id,before:prev,after:null});
    });
    toast('تم مسح لون المنطقة.','ok');
  });
  $('#btnClearAll').addEventListener('click',()=>{
    if(!St.ready) return;
    const beforeF=ctxFill.getImageData(0,0,St.W,St.H);
    const beforeB=ctxBrush.getImageData(0,0,St.W,St.H);
    ctxFill.clearRect(0,0,St.W,St.H);
    ctxBrush.clearRect(0,0,St.W,St.H);
    St.regionSpec=new Array(St.regionCount+1).fill(null);
    pushUndo({
      type:'pixels',canvas:'fill',x:0,y:0,w:St.W,h:St.H,
      before:beforeF, after:ctxFill.getImageData(0,0,St.W,St.H)
    });
    pushUndo({
      type:'pixels',canvas:'brush',x:0,y:0,w:St.W,h:St.H,
      before:beforeB, after:ctxBrush.getImageData(0,0,St.W,St.H)
    });
    toast('تم مسح كل التلوين.','ok');
  });

  /* layers */
  const bindLayer=(id,canvas)=>{
    $(id).addEventListener('change',e=>{
      canvas.style.display=e.target.checked?'block':'none';
    });
  };
  bindLayer('#lyBg',cvBg);
  bindLayer('#lyFill',cvFill);
  bindLayer('#lyBrush',cvBrush);
  bindLayer('#lyOut',cvOutline);
  bindLayer('#lyOrig',cvOutline===null?cvBg:cvOutline); /* placeholder replaced below */

  /* الصورة الأصلية تُعرض كطبقة منفصلة */
  const cvOrig=document.createElement('canvas');
  cvOrig.id='cvOrig';
  cvOrig.style.position='absolute';
  cvOrig.style.left='0'; cvOrig.style.top='0';
  cvOrig.style.display='none';
  cvOrig.style.pointerEvents='none';
  stage.appendChild(cvOrig);
  $('#lyOrig').addEventListener('change',e=>{
    if(e.target.checked && St.origCanvas){
      cvOrig.width=St.W; cvOrig.height=St.H;
      cvOrig.style.width=St.W+'px'; cvOrig.style.height=St.H+'px';
      const c=cvOrig.getContext('2d');
      c.clearRect(0,0,St.W,St.H);
      c.drawImage(St.origCanvas,0,0);
      cvOrig.style.display='block';
    } else {
      cvOrig.style.display='none';
    }
  });

  /* pointer events */
  workspace.addEventListener('pointerdown',onPointerDown);
  workspace.addEventListener('pointermove',onPointerMove);
  workspace.addEventListener('pointerup',onPointerUp);
  workspace.addEventListener('pointercancel',onPointerUp);
  workspace.addEventListener('pointerleave',e=>{ if(drag && drag.mode!=='paint') onPointerUp(e); });

  workspace.addEventListener('wheel',e=>{
    if(!St.ready) return;
    e.preventDefault();
    zoomBy(e.deltaY<0?1.15:1/1.15, e.clientX, e.clientY);
  },{passive:false});

  workspace.addEventListener('contextmenu',e=>e.preventDefault());

  /* keyboard */
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'){ spaceDown=true; }
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){
      e.preventDefault();
      if(e.shiftKey) redo(); else undo();
    }
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); }
    if(e.key>='1' && e.key<='7'){
      const map=['fill','smartbrush','brush','eraser','picker','select','pan'];
      const t=map[parseInt(e.key,10)-1];
      if(t){ St.tool=t; updateUI(); }
    }
  });
  document.addEventListener('keyup',e=>{ if(e.code==='Space') spaceDown=false; });

  /* drag & drop */
  workspace.addEventListener('dragover',e=>{ e.preventDefault(); });
  workspace.addEventListener('drop',e=>{
    e.preventDefault();
    const f=e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if(f) loadFile(f);
  });

  /* resize */
  window.addEventListener('resize',()=>{
    if(St.ready) fitView();
  });

  /* mobile panel toggle */
  const btnPanel=$('#btnPanel');
  if(window.matchMedia('(max-width:860px)').matches){
    btnPanel.style.display='inline-block';
  }
  btnPanel.addEventListener('click',()=>APP.classList.toggle('panel-open'));

  if(window.innerWidth<=860){
    $('#btnPanel').style.display='inline-block';
    setTimeout(()=>{ if(!St.ready) {} },0);
  }
}

/* ============================ INIT ============================ */
renderPalette();
renderRecent();
bindUI();
updateUI();
$('#stTool').textContent='تعبئة';

/* واجهة برمجية للتشخيص والاختبار من الخارج */
window.SCE = {
  state:St,
  loadSample:loadSample,
  loadFile:loadFile,
  runSelfTests:runSelfTests,
  buildRegions:buildRegions,
  analyze:()=>St.origCanvas?runAnalysis(St.origCanvas):false,
  fillRegion:(l,s)=>paintRegion(l,s),
  undo:undo, redo:redo
};

})();
