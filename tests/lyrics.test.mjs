// Typed words on badly heard words. Build site/ first. node --test tests/lyrics.test.mjs
import test from'node:test';import a from'node:assert/strict';import{align,clean}from'../site/lyrics.js';import{tidy,cut}from'../site/speech.js';
const T=['காலை நேரம் உம்மைத் தேடுவேன்','நல்ல தேவா உம்மைப் பாடுவேன்','எந்தன் வாழ்வில் ஒளி தந்தவர்','என்றும் என்னை நடத்திச் செல்பவர்','நன்றி சொல்வேன் நன்றி சொல்வேன்','என் இயேசுவே நன்றி சொல்வேன்','நன்றி சொல்வேன் நன்றி சொல்வேன்','என் ராஜாவே நன்றி சொல்வேன்'];let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
test('words find their place although a third of the letters is wrong',()=>{let t=12;const real=T.map(l=>{t+=1.2;return l.split(' ').map(w=>{const s=t;t+=.25+.12*w.length+rnd()*.3;return[s,t-.05,w]})}),all=real.flat(),L=[...'கதபமனலவசர'];
  const heard=real.map(l=>l.filter(()=>rnd()>.12).map(([x,y,w])=>[x+rnd()*.1,y,[...w].filter(()=>rnd()>.18).map(c=>rnd()<.15?L[Math.floor(rnd()*10)]:c).join('')||'க']));
  const got=align('[Verse]\n'+T.join('\n'),heard,12,60),g=got.flat(),e=g.map((w,i)=>Math.abs(w[0]-all[i][0])).sort((x,y)=>x-y);console.log('error, middle',e[e.length>>1].toFixed(2),'90%',e[Math.floor(e.length*.9)].toFixed(2));a.deepEqual(got.map(l=>l.map(w=>w[2]).join(' ')),T);a.ok(e[e.length>>1]<.25);a.ok(e[Math.floor(e.length*.9)]<1);a.ok(g.every((w,i)=>!i||w[0]>g[i-1][0]))});
test('nothing heard: spread over the song',()=>{const g=align('a b c\nd e f',[],10,40).flat();a.equal(g.length,6);a.equal(g[0][0],10);a.ok(g[5][0]<40&&g[5][0]>25)});
test('chord marks, numbers and signs are left out',()=>a.deepEqual(clean('[Chorus]\n1. ab, cd!\n\n(2) ef'),[['ab','cd'],['ef']]));
test('stuttered letters',()=>{a.equal(tidy('உும்மை'),'உம்மை');a.equal(tidy('என்ன்றும்'),'என்றும்');a.equal(tidy('ேரம்'),'ரம்');a.equal(tidy('ச'),'');a.equal(tidy('என்ன'),'என்ன');a.equal(tidy('நன்றி'),'நன்றி');a.equal(tidy('ஆ'),'ஆ')});
test('cut at the longest pause',()=>a.deepEqual(cut([[1,2,'a'],[2.2,3,'b'],[5,6,'c'],[6.1,7,'d']],1,7),[4,2]));
