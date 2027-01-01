// Labels live in a small screen-space layer. Moving the world must not lay out
// every hidden city's text, port illustration and banner on each wheel frame.
const ns='http://www.w3.org/2000/svg';
const paint=['fill','fill-opacity','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-dasharray','paint-order','font-family','font-size','font-weight','font-style','letter-spacing','text-anchor','dominant-baseline','opacity','visibility'];
const dynamic=['x','y','width','height','transform','d'];
function copyPaint(original,copy){
 const style=getComputedStyle(original);
 for(const key of paint)copy.style.setProperty(key,style.getPropertyValue(key));
}
export function prepareMapScreenLabels(svg){
 const camera=svg.querySelector('[data-map-camera-scene]'),layer=document.createElementNS(ns,'g');layer.dataset.mapScreenLabels='';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 const transforms=new WeakMap();
 const hideEmptyCaptions=svg.dataset.mapDimension==='3d'&&svg.closest('.strategy-map-first')&&!svg.closest('.command-map');
 function emptyCaption(place){
  return !!(hideEmptyCaptions&&place&&place.classList.contains('is-map-name-hidden')&&!place.classList.contains('selected')&&!place.classList.contains('is-town-focused'));
 }
 const matrix=(node,frameMatrices)=>{
  const text=node.getAttribute('transform');if(!text)return null;
  const cached=transforms.get(node);if(cached?.text===text)return cached.matrix;
  // The controller assigns the same new scale to hundreds of glyphs.
  // Parse each distinct transform at most once during this camera frame.
  if(frameMatrices.has(text))return frameMatrices.get(text);
  let m=new DOMMatrix();for(const [,name,values]of text.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)){
   const a=values.trim().split(/[\s,]+/).map(Number);
   if(name==='matrix')m=m.multiply(new DOMMatrix(a));else if(name==='translate')m=m.translate(a[0],a[1]||0);else if(name==='scale')m=m.scale(a[0],a[1]??a[0]);else if(name==='rotate')m=m.translate(a[1]||0,a[2]||0).rotate(a[0]).translate(-(a[1]||0),-(a[2]||0));else if(name==='skewX')m=m.skewX(a[0]);else m=m.skewY(a[0]);
  }transforms.set(node,{text,matrix:m});frameMatrices.set(text,m);return m;
 };
 const sources=[...camera.querySelectorAll('[data-map-glyph],[data-map-overview-glyph],.geography-labels text,.atlas-province-labels text')].filter(node=>!node.parentElement.closest('[data-map-glyph],[data-map-overview-glyph]'));
 function readGlyph(source){
  const ancestry=[];for(let node=source;node&&node!==camera;node=node.parentElement)ancestry.push({node,opacity:node.classList.contains('geography-labels')?1:Number(getComputedStyle(node).opacity)||0});
  const clone=source.cloneNode(true),originals=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')],pairs=[];
  for(let i=0;i<originals.length;i++){
   const original=originals[i],copy=copies[i];if(copy.tagName==='script'){copy.remove();continue;}
   copyPaint(original,copy);
   for(const a of [...copy.attributes])if(a.name.startsWith('data-')||['role','tabindex','aria-label'].includes(a.name))copy.removeAttribute(a.name);
   copy.style.setProperty('pointer-events','none','important');pairs.push({original,copy});
  }
  if(source.hasAttribute('data-map-overview-glyph'))clone.classList.toggle('atlas-capital-focus',!!source.closest('.selected'));
  const cityLabel=source.hasAttribute('data-map-glyph')?source.closest('.national-node.node-city'):null;
  if(cityLabel){
   clone.classList.add('atlas-city-caption');
   clone.classList.toggle('atlas-picked',cityLabel.classList.contains('selected'));
   clone.classList.toggle('atlas-intel',!!source.querySelector('.map-city-gold'));
  }
  clone.removeAttribute('transform');clone.style.opacity='1';clone.style.display='';clone.style.visibility='visible';
  const slot=document.createComment('map-label-source'),leaf=source.tagName==='text';
  let children,hit;const hits=[];if(!leaf){
   children=[...source.childNodes];const hitTree=source.cloneNode(true),hitNodes=[hitTree,...hitTree.querySelectorAll('*')];
   for(let i=1;i<hitNodes.length;i++){
    const hit=hitNodes[i];if(['text','title','script','defs','image','foreignObject'].includes(hit.tagName)){hit.remove();continue;}
    hit.removeAttribute('id');hits.push({original:originals[i],copy:hit});
   }
   // Retain the real city/flag/banner hit geometry and its command attributes.
   // Only text leaves leave the world tree; an approximate bounding box would
   // either miss city symbols or cover neighbouring building click targets.
   hit=document.createElementNS(ns,'g');hit.style.opacity='0';hit.setAttribute('aria-hidden','true');hit.append(...hitTree.childNodes);
  }
  return {source,clone,cityLabel,suppressed:emptyCaption(cityLabel),display:source.hasAttribute('data-map-overview-glyph')?'inline':'',pairs,hits,hit,ancestry,chain:[...ancestry].reverse(),slot,leaf,children,place:source.closest('[data-city],[data-junction],[data-command-city]'),geography:!!ancestry.find(a=>a.node.classList.contains('geography-labels'))};
 }
 // Finish every computed style read before changing the live SVG. Interleaving
 // reads and replacements forced a full layout for each successive glyph.
 const states=sources.map(readGlyph);
 // Offscreen glyphs still have to remember their drawing order, but keeping
 // thousands of invisible SVG descendants mounted makes every dialog's inert
 // change and every command-screen transition restyle the whole country.
 for(const state of states){
  const {source,leaf,slot,hit}=state;
  state.anchor=document.createComment('label');layer.append(state.anchor);
  if(leaf)source.replaceWith(slot);else source.replaceChildren(hit);
 }
 svg.append(layer);
 let disposed=false,lastView,lastBounds;
 return {
  refreshPlaces(changed){
   // Re-read only the affected glyphs, including inherited selection colours.
   const affected=states.filter(s=>changed.has(s.source.parentNode));
   for(const s of affected)s.source.replaceChildren(...s.children);
   const updated=affected.map(s=>readGlyph(s.source));
   for(const [i,s] of affected.entries()){
    s.clone.replaceWith(updated[i].clone);
    Object.assign(s,updated[i]);s.alpha=undefined;s.source.replaceChildren(s.hit);
    if(s.hover)s.clone.classList.add('atlas-hover');
   }
  },
  hover(place){
   const changed=[];
   for(const state of states){
    const hover=!!place&&state.place===place;
    if(state.hover===hover)continue;state.hover=hover;
    if(state.place)state.clone.classList.toggle('atlas-hover',hover);
    if(state.suppressed)changed.push(state);
    for(const {original,copy}of state.pairs)if(copy.matches('.national-place-name,.junction-name,.overview-place-name,.map-city-banner,.map-staff-status'))copy.style.visibility=hover?'visible':original.style.visibility;
   }
   if(changed.length&&lastView)this.apply(lastView,lastBounds,changed);
  },
  refreshText(){
   for(const state of states)if(state.place)for(const {original,copy}of state.pairs){
    if((original.tagName==='text'||original.tagName==='title')&&original.textContent!==copy.textContent)copy.textContent=original.textContent;
   }
  },
  refresh(){for(const state of states)for(const {original,copy}of [...state.pairs,...state.hits]){
   if(copy===state.clone){
    state.suppressed=emptyCaption(state.cityLabel);
    continue;
   }
   for(const key of dynamic){const value=original.getAttribute(key);if(value!==copy.getAttribute(key)){if(value===null)copy.removeAttribute(key);else copy.setAttribute(key,value);}}
   for(const key of ['display','visibility','opacity']){const value=original.style[key];if(copy.style[key]!==value)copy.style[key]=value;}
  }},
  apply(view,bounds,items=states){
   lastView=view;lastBounds=bounds;
   if(disposed)return;const base=svg.viewBox.baseVal,unit=Math.min(bounds.width/base.width,bounds.height/base.height),scale=Math.min(bounds.width/view.width,bounds.height/view.height),left=(bounds.width-view.width*scale)/2-view.x*scale,top=(bounds.height-view.height*scale)/2-view.y*scale;
   const moving=svg.dataset.mapCameraMoving==='true',frameMatrices=new Map();
   const transform=`matrix(${1/unit},0,0,${1/unit},${base.x-(bounds.width-base.width*unit)/2/unit},${base.y-(bounds.height-base.height*unit)/2/unit})`;
   if(layer.getAttribute('transform')!==transform)layer.setAttribute('transform',transform);
   for(const state of items){
    // The collision pass hides every painted part of these captions.
    // Leave their hit shapes in the world; project a name on hover.
    if(state.suppressed&&!state.hover){
     if(state.clone.parentNode)state.clone.remove();
     continue;
    }
    let opacity=state.leaf||state.source.isConnected?1:0;
    // A retained town outside the camera has no active labels. Check
    // the place before walking its glyphs and nested banner groups.
    if(opacity&&state.place?.style.display==='none')opacity=0;
    if(opacity)for(const {node,opacity:initialOpacity}of state.ancestry){
     if(node.style.display==='none'||node.style.visibility==='hidden'||node.classList.contains('is-marker-hidden')||node.classList.contains('is-label-hidden')){opacity=0;break;}
     opacity*=node.style.opacity===''?initialOpacity:Number(node.style.opacity);
     if(!opacity)break;
    }
    // One mutable projection per visible glyph. Most ancestors have no
    // transform, so avoid allocating and multiplying identity matrices.
    let p;
    if(opacity){
     p=new DOMMatrix([scale,0,0,scale,left,top]);
     for(const {node}of state.chain){const local=matrix(node,frameMatrices);if(local)p.multiplySelf(local);}
    }
    const visible=opacity&&p.e>-200&&p.f>-200&&p.e<bounds.width+200&&p.f<bounds.height+200;
    if(!visible){
     // These labels are in screen space. Hide them at once, but avoid
     // rebuilding their styled descendants when the wheel reverses.
     if(state.clone.parentNode){
      if(!moving)state.clone.remove();
      else if(state.alpha!==0){state.clone.style.opacity='0';state.alpha=0;}
     }
     continue;
    }
    if(state.clone.style.display!==state.display)state.clone.style.display=state.display;
    if(!state.clone.parentNode)state.anchor.after(state.clone);
    if(state.place&&!state.display)state.clone.classList.toggle('town-caption',state.place.classList.contains('is-town-focused'));
    const alpha=opacity*(state.geography&&svg.classList.contains('map-close')?.35:1);
    if(state.alpha!==alpha){state.clone.style.opacity=String(alpha);state.alpha=alpha;}
    state.clone.setAttribute('transform',`matrix(${p.a},${p.b},${p.c},${p.d},${p.e},${p.f})`);
   }
  },
  destroy(){if(disposed)return;disposed=true;for(const state of states){if(state.leaf)state.slot.replaceWith(state.source);else state.source.replaceChildren(...state.children);}layer.remove();}
 };
}
