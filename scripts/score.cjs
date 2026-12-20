// Original 13-bar race cue. 150 bpm, one sixteenth every 100 ms.
// node scripts/score.cjs | ffmpeg -f f32le -ar 44100 -ac 2 -i - -b:a 160k race.mp3
const hz=44100, duration=20.8, count=Math.round(duration*hz);
const left=new Float32Array(count),right=new Float32Array(count);
const tau=Math.PI*2, sin=Math.sin, exp=Math.exp;
let seed=749;
const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
const frequency=n=>440*Math.pow(2,(n-69)/12);
const clock=t=>t*.1+(Number.isInteger(t)&&t%2===1?.009:0);
function note(start,length,volume,side,sample) {
  const offset=Math.round(clock(start)*hz), n=Math.round(length*.1*hz);
  const l=volume*Math.sqrt(.5-.5*side), r=volume*Math.sqrt(.5+.5*side);
  for(let j=0;j<n && j+offset<count;j++) {
    const y=sample(j/hz,j/n)*Math.min(1,j/65,(n-j)/380);
    left[j+offset]+=l*y;
    right[j+offset]+=r*y;
  }
}
function pipe(n,t,len,level=1) {
  const w=tau*frequency(n);
  note(t,len,.117*level,.11,(s,p)=>{
    const a=w*(s-.0016*(1-exp(-s*128))) + .5*Math.max(0,p-.45)*sin(35*s);
    const z=sin(a)+.27*sin(2*a+.3)+.28*sin(3*a)+.1*sin(5*a+.3);
    return z*(.66+.35*exp(-s*14))*(1-p**5);
  });
  note(t+.07,len,.034*level,-.26,(s,p)=>sin(w*s*1.004)*(1-p));
}
function chime(n,t,len,level=.8) {
  const w=tau*frequency(n);
  note(t,len,level*.13,-.2,(s,p)=>exp(-p*5)*(sin(w*s)+.22*sin(w*2.02*s)+.12*sin(w*3*s)));
}
function bass(n,t,len) {
  const w=tau*frequency(n);
  note(t,len,.205,0,(s,p)=>{
    const a=w*s+.15*(1-exp(-s*160));
    return (sin(a)+.36*sin(2*a)+.14*sin(3*a)+.07*sin(4*a))*exp(-p*1.2);
  });
}
function chord(tones,t,len,level=1) {
  tones.forEach((n,i)=>{
    const w=tau*frequency(n);
    note(t+.025*i,len,.046*level,i%2?.48:-.54,(s,p)=>{
      const a=w*s;
      return exp(-p*2.7)*(sin(a+.8*exp(-s*32)*sin(2*a))+.23*sin(a*2.003)+.15*sin(a*3));
    });
  });
}
function kick(t,v=1) {
  note(t,2.8,.245*v,0,s=>exp(-17*s)*sin(tau*(52*s+2.54*(1-exp(-45*s))))+.25*exp(-180*s)*noise());
}
function snare(t,v=1) {
  let last=0;
  note(t,2,.125*v,-.14,s=>{
    const a=noise(),x=a-.56*last; last=a;
    return x*exp(-19*s)+.75*exp(-30*s)*sin(tau*(179*s+.33*(1-exp(-40*s))));
  });
}
function hat(t,v=1,open=false){
  let last=0;
  note(t,open?2.55:.85,.034*v,.29,s=>{
    const a=noise(),x=a-last;last=a;
    return x*exp(-(open?19:65)*s);
  });
}
// A pair of triads per bar, then a held D6/9.
const D=[57,62,66,71], G=[59,62,67,71], A=[55,61,64,71], B=[57,63,66,71],
      E=[55,59,62,66], F=[58,61,64,69], bm=[57,62,66,69], gm=[58,62,64,67];
const bars=[
  [D,D,[38,45,47,49],[69,0,69,0,69,0,73,74]],
  [D,D,[38,45,47,45],[78,81,83,81,78,0,76,74]],
  [G,G,[43,50,52,50],[79,0,78,76,74,71,0,74]],
  [F,F,[42,49,52,46],[73,76,78,82,81,78,76,73]],
  [bm,[56,62,64,71],[35,42,40,44],[74,78,0,83,80,76,0,74]],
  [E,A,[40,47,45,49],[71,74,78,76,73,0,69,73]],
  [D,[60,62,66,69],[38,45,42,38],[74,78,81,0,84,81,78,74]],
  [G,G,[43,47,50,54],[83,0,81,79,78,79,0,83]],
  [gm,gm,[43,46,50,52],[82,0,79,76,74,70,0,76]],
  [D,B,[42,45,47,42],[78,81,86,81,83,78,75,71]],
  [E,A,[40,43,45,49],[76,79,83,86,85,81,79,76]],
  [[58,62,65,67],[60,64,67,69],[46,53,48,55],[77,74,70,74,76,79,81,85]]
];
for(let i=0;i<bars.length;i++) {
  const t=i*16, [a,b,low,melody]=bars[i];
  if(i===0) {
    for(let j=0;j<3;j++){chime(76,t+j*4,3,.58);hat(t+j*4,.6);}
    for(const j of [10,11,12,13,14,15])snare(j,.12+(j-10)*.095);
    bass(45,12,2.9);pipe(69,12,1.8);pipe(73,14,1.8);
    continue;
  }
  for(let j=0;j<4;j++) {
    const u=t+j*4;
    kick(u,j%2?.55:.89);
    if(j%2===1)snare(u,.92);
    hat(u,.48);
    hat(u+2,.85,j===3&&i%2===0);
    if(i>=8){hat(u+1,.37);hat(u+3,.42);}
    if(i===11&&j>=2)for(const k of [1,2,3])snare(u+k,.28+.09*k);
    bass(low[j],u,j===3?2.3:3.15);
    if(j===3||i>=8&&j===1)bass(low[j]+12,u+3,.87);
    chord(j<2?a:b,u+2,1.75,.9);
  }
  if(i%2===1){snare(t+11,.36);kick(t+14,.6);}
  melody.forEach((pitch,j)=>{
    if(pitch===0)return;
    const len=melody[j+1]===0?3.7:j%2?1.44:1.9;
    pipe(pitch,t+2*j,len,j%2?.89:1);
    if(i>=8&&j%2===0)chime(pitch+12,t+2*j,3,.36);
    if(melody[j+1]===0)chime(pitch-5,t+2*j+2,1.9,.42);
  });
}
kick(192);snare(192,.62);hat(192,1.15,true);bass(38,192,12.6);
chord([54,57,62,64,71],192,13.9,1.3);
[74,78,81,83,86].forEach((n,i)=>chime(n,192+i*.63,11.6,.8));
pipe(86,192,7.2,.69);pipe(78,192,7.2,.53);
const pcm=new Float32Array(count*2), delay=Math.round(.195*hz);
for(let i=0;i<count;i++){
  if(i>=delay){
    left[i]+=.108*right[i-delay];
    right[i]+=.116*left[i-delay];
  }
  const fade=Math.min(1,(count-i)/(hz*.28));
  pcm[2*i]=.9*Math.tanh(left[i]*2.45)*fade;
  pcm[2*i+1]=.9*Math.tanh(right[i]*2.45)*fade;
}
process.stdout.write(Buffer.from(pcm.buffer));
