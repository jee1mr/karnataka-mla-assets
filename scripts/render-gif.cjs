// Render the share card deterministically from the same filings and timeline as the site.
// Requires @napi-rs/canvas and gifenc. See README for the pinned versions.
const fs = require('node:fs');
const path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const root = path.resolve(__dirname,'..');
const file = x => path.join(root,x);
const source = name => fs.readFileSync(file(name),'utf8');
const Race = Function(source('race-data.js') + '\n' + source('race.js') + '\nreturn Race;')();
const W = 1200, H = 630;
const paper = '#fffdf8', ink = '#142b40', faint = '#e5e5df', muted = '#516575',
      vermilion = '#ba3624', blue = '#245675';
const faces = [];
let building;
const main = createCanvas(W,H), c = main.getContext('2d');
function rect(x,y,w,h,fill) {
  c.fillStyle = fill;
  c.fillRect(x,y,w,h);
}
function type(str,x,y,size,weight=500,colour=ink,align='left',face='Plex',maxWidth=Infinity) {
  c.fillStyle = colour;
  c.textAlign = align;
  c.font = Math.round(weight / 100)*100+' '+size+'px '+face+', Rupee';
  if (c.measureText(str).width > maxWidth) c.fillText(str,x,y,maxWidth);
  else c.fillText(str,x,y);
}
function draw(t) {
  const {rows,year,result,closing} = Race.frame(t);
  // Stable portrait key for the small looping version. Only bars, values and
  // standings change so the name of each lane stays readable on a phone.
  const x = 376, span = 469, step = 45.5;
  rect(0,0,W,H,paper);
  rect(29,19,24,8,'#f7bf21');
  rect(29,27,24,8,'#c23825');
  type('KARNATAKA ASSEMBLY     /     2008–2023',65,34,18,630);
  type('Which MLAs gained the most?',26,81,46,675,ink,'left','Newsreader',640);
  c.drawImage(building,671,16,294,77);
  type(result ? 'Gains' : String(year),1170,76,62,650,vermilion,'right','Newsreader');
  rect(28,97,1144,2,ink); rect(28,101,1144,1,ink);
  const title = result ? 'INCREASE' : closing ? 'REMOVING HEAD STARTS' : 'DECLARED ASSETS';
  type('#',35,128,15,620,muted);
  type('MLA  /  FILING YEARS',111,128,15,620,muted);
  type(title+'  ·  ₹ CRORE',x,128,15,630,muted);
  type('START',1038,128,15,620,muted,'right');
  type(result ? 'LAST' : 'CHANGE',1168,128,15,620,muted,'right');
  rect(28,137,1144,1,'#abb4b6');
  for(let n=0;n<=1600;n+=400) rect(Math.round(x+span*n/Race.cap),138,1,455,n===0?'#a4b0b5':faint);
  rows.forEach(r => {
    const {p,active,rank} = r;
    const cy = Math.round(138 + (p.i+.5)*step);
    const emphasis = rank===1;
    const colour = emphasis ? vermilion : blue;
    const face = faces[p.i];
    const w = Math.round(40*face.width/face.height);
    c.drawImage(face,Math.round(80-w/2),cy-20,w,40);
    type(rank ? String(rank) : '–',41,cy+6,19,emphasis?750:520,emphasis?vermilion:muted,'center');
    type(p.name+(p.first.partial?'*':''),111,cy-1,20,640,active?ink:muted,'left','Plex',249);
    type(p.first.year+'–'+p.last.year,111,cy+16,14,510,muted);
    const len = Math.round(span*r.amount/Race.cap);
    const init = Math.round(span*r.start/Race.cap);
    if(active){
      rect(x,cy-11,len,22,colour);
      if(init>0)rect(x,cy-11,init,22,emphasis?'#e7a698':'#a7bdc7');
    } else {
      rect(x,cy-6,len,12,'#d9e0e2');
    }
    const label = active ? Race.money(r.amount,result?2:0,result) : 'Starts '+p.first.year;
    type(label,x+len+9,cy+7,20,active?690:480,emphasis?vermilion:active?ink:muted);
    type(Race.money(r.base,2),1038,cy+7,19,480,muted,'right');
    type(result ? Race.money(r.value,2) : !active ? '–' : Race.money(r.gain,0,true),1168,cy+7,19,560,ink,'right');
    rect(28,Math.round(cy+step/2),1144,1,faint);
  });
  rect(28,593,1144,1,ink);
  type(result ? 'ECI + ADR / MyNeta   ·   Family assets, last filing minus start   ·   *Haris’s 2008 record is incomplete' :
       'ECI + ADR / MyNeta   ·   Values between filings are illustrative   ·   *Haris’s 2008 record is incomplete',
       28,618,16,480,muted,'left','Plex',843);
  type('jeevanmr.com/karnataka-mla-assets',1170,618,16,620,ink,'right');
  return c.getImageData(0,0,W,H).data;
}

async function mainGif() {
  for(const [key,face] of [['newsreader','Newsreader'],['plex','Plex'],['rupee','Rupee']]) {
    if (!GlobalFonts.registerFromPath(file('fonts/'+key+'.woff2'),face)) throw Error('Missing font '+key);
  }
  building = await loadImage(file('soudha.svg'));
  for(const person of Race.racers) faces.push(await loadImage(file('portraits/head-'+person.last.id+'.webp')));
  const folder = process.argv[2];
  if (folder) {
    for(const sec of [0,5.6,10.4,12,16.8,18.45,19.2]){
      draw(sec);
      fs.writeFileSync(path.join(folder,'still-'+sec+'.png'),main.toBuffer('image/png'));
    }
    return;
  }
  // One palette keeps the unchanging artwork identical in every frame.
  const samples = Buffer.concat([Race.finish,0,10.4,16.8].map(t=>Buffer.from(draw(t))));
  const palette = quantize(samples,255);
  encode(palette, 'karnataka-mla-assets.gif', 5, 1);
  // The short loop keeps all the election stops and the same first frame.
  // Fewer updates and a faster run put the link preview under 600 kB.
  encode(palette, 'preview.gif', 25, 2.5);
}

function encode(palette, filename, stride, speed) {
  const transparentIndex = palette.length;
  const encoder = GIFEncoder();
  const start = draw(Race.finish);
  const toIndex = frame => applyPalette(frame,palette);
  let previous = toIndex(start), delay = 175, first = true;
  let pending = previous;
  function flush(){
    encoder.writeFrame(pending,W,H,{
      ...(first ? {palette:palette.concat([[0,0,0]]),repeat:0} : {transparent:true,transparentIndex}),
      dispose:1, delay:delay*10
    });
    first=false;
  }
  const ticks = Math.ceil(Race.finish*100/stride);
  for(let tick=0; tick<=ticks; tick++){
    const current=toIndex(draw(Math.min(Race.finish,tick*stride/100)));
    const next = new Uint8Array(current.length);
    let changed = false;
    for (let i=0;i<next.length;i++){
      if (current[i]===previous[i]) next[i]=transparentIndex;
      else {next[i]=current[i];changed=true;}
    }
    if (changed) {
      flush(); pending=next; previous=current; delay=0;
    }
    delay+=stride/speed;
  }
  delay+=185; flush(); encoder.finish();
  const data=encoder.bytes();
  if (filename==='preview.gif' && data.length>=600000) throw Error('Link preview must stay below 600 kB');
  fs.writeFileSync(file(filename),data);
}
mainGif().catch(error=>{console.error(error);process.exitCode=1});
