import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HARMONIC_NODES_STATIONS, HARMONIC_NODES_CASES, HARMONIC_NODES_SOURCES,
  STANDARD_GUITAR_STRINGS, supportsHarmonicAt, lowestHarmonicAt,
  createHarmonicNodesDraft, writeHarmonicNodesDraft, gradeHarmonicNodesDraft, harmonicNodesPlan,
} from '../src/guitar-harmonic-nodes-model.js';

const guide={string:'g3',node:'one-third',pitch:'d5'};
const transfer={string:'a2',node:'one-quarter',pitch:'a4'};
const hz = m => 440*2**((m-69)/12);
const close = (left,right,margin=1e-10)=>assert.ok(Math.abs(left-right)<margin,`${left} ≠ ${right}`);

test('standard six-string numbering is given as sounding MIDI, not written up an octave',()=>{
  assert.deepEqual(STANDARD_GUITAR_STRINGS.map(({number,midi,name})=>[number,midi,name]),[
    [6,40,'E2'],[5,45,'A2'],[4,50,'D3'],[3,55,'G3'],[2,59,'B3'],[1,64,'E4'],
  ]);
  for(const s of STANDARD_GUITAR_STRINGS)close(s.frequencyHz,hz(s.midi));
  assert.deepEqual(HARMONIC_NODES_CASES.guide.options.string.map(x=>x.number),[5,4,3,2]);
  assert.deepEqual(HARMONIC_NODES_STATIONS.map(x=>x.id),['string','node','pitch']);
  assert.ok(HARMONIC_NODES_SOURCES.some(x=>x.url.includes('openstax.org')));
  assert.ok(HARMONIC_NODES_SOURCES.some(x=>x.url.includes('unsw.edu.au')));
  assert.ok(HARMONIC_NODES_SOURCES.some(x=>x.url.includes('yamaha.com')));
});

test('node arithmetic preserves mirror positions, reduced rational order and midpoint ambiguity',()=>{
  assert.equal(lowestHarmonicAt(1,3),3);
  assert.equal(lowestHarmonicAt(2,3),3);
  assert.equal(lowestHarmonicAt(1,4),4);
  assert.equal(lowestHarmonicAt(3,4),4);
  assert.equal(lowestHarmonicAt(2,4),2);
  assert.equal(lowestHarmonicAt(9,12),4);
  assert.equal(lowestHarmonicAt(2,8),4);
  assert.equal(lowestHarmonicAt(0,4),null);
  assert.equal(lowestHarmonicAt(4,4),null);
  assert.equal(lowestHarmonicAt('1',4),null);
  assert.equal(lowestHarmonicAt(1,1.5),null);
  assert.equal(supportsHarmonicAt(4,1,2),true);
  assert.equal(supportsHarmonicAt(2,1,2),true);
  assert.equal(supportsHarmonicAt(2,1,4),false);
  assert.equal(supportsHarmonicAt(2,3,4),false);
  assert.equal(supportsHarmonicAt(3,1,2),false);
  assert.equal(supportsHarmonicAt(3,1,3),true);
});

test('exhausting both sets of authored choices leaves only two correct mirror locations per case',()=>{
  const independent={
    guide:{string:'g3',nodes:['one-third','two-thirds'],pitch:'d5'},
    transfer:{string:'a2',nodes:['one-quarter','three-quarters'],pitch:'a4'},
  };
  let combinations=0, full=0, correct=0;
  for(const [caseId,{options}] of Object.entries(HARMONIC_NODES_CASES)){
    const [strings,nodes,pitches]=['string','node','pitch'].map(k=>[null,...options[k].map(x=>x.id)]);
    const target=independent[caseId];
    for(const string of strings)for(const node of nodes)for(const pitch of pitches){
      combinations++;
      const receipt=gradeHarmonicNodesDraft(caseId,{string,node,pitch});
      if(!string||!node||!pitch){
        assert.equal(receipt.verdict,'incomplete');
        assert.deepEqual(receipt.feedback,{string:'',node:'',pitch:''});
        continue;
      }
      full++;
      const criteria={string:string===target.string,node:target.nodes.includes(node),pitch:pitch===target.pitch};
      const passed=Object.values(criteria).every(Boolean);
      assert.deepEqual(receipt.criteria,criteria);
      assert.equal(receipt.passed,passed);
      assert.equal(receipt.verdict,passed?'accepted':'revise');
      if(passed)correct++;
    }
  }
  assert.deepEqual([combinations,full,correct],[300,160,4]);
});

test('separate feedback does not conflate pitch name, register, selected string or lowest harmonic',()=>{
  const wrongRegister=gradeHarmonicNodesDraft('guide',{...guide,pitch:'d4'});
  const wrongString=gradeHarmonicNodesDraft('guide',{...guide,string:'d3'});
  const midpoint=gradeHarmonicNodesDraft('transfer',{...transfer,node:'one-half'});
  assert.deepEqual(wrongRegister.criteria,{string:true,node:true,pitch:false});
  assert.deepEqual(wrongString.criteria,{string:false,node:true,pitch:true});
  assert.deepEqual(midpoint.criteria,{string:true,node:false,pitch:true});
  assert.match(midpoint.feedback.node,/也允许第四阶.*第二阶/);
  assert.match(wrongRegister.feedback.pitch,/D5/);
  assert.match(wrongString.feedback.string,/G3/);
});

test('mirror nodes preserve exactly the synthesized signal, not their distinct physical coordinates',()=>{
  for(const [id,base,mirror,mode,openMidi,nearest] of [
    ['guide',guide,'two-thirds',3,55,74],
    ['transfer',transfer,'three-quarters',4,45,69],
  ]){
    const a=harmonicNodesPlan(id,base), b=harmonicNodesPlan(id,{...base,node:mirror});
    assert.notEqual(a.nodeId,b.nodeId);
    assert.notDeepEqual(a.nodeRatio,b.nodeRatio);
    assert.equal(a.nodeRatio[0]+b.nodeRatio[0],a.nodeRatio[1]);
    assert.equal(a.nodeRatio[1],b.nodeRatio[1]);
    const signal=({nodeId,nodeRatio,...rest})=>rest;
    assert.deepEqual(signal(a),signal(b));
    assert.equal(a.mode,mode);
    assert.equal(a.openMidi,openMidi);
    assert.equal(a.midi,nearest);
    close(a.frequencyHz,mode*hz(openMidi));
    assert.equal(a.physicalTechniqueAssessed,false);
  }
  const pure=harmonicNodesPlan('guide',guide);
  close(pure.centsFromEqualTemperament,1200*Math.log2(3)-1900,1e-9);
  assert.notEqual(pure.frequencyHz,hz(74),'third harmonic must not snap to D5 equal temperament');
  assert.equal(harmonicNodesPlan('transfer',transfer).frequencyHz,440);
});

test('wrong physical inputs change preview; absent or contradictory pitch predictions never do',()=>{
  const original=harmonicNodesPlan('guide',guide);
  assert.deepEqual(harmonicNodesPlan('guide',{...guide,pitch:null}),original);
  assert.deepEqual(harmonicNodesPlan('guide',{...guide,pitch:'d4'}),original);
  const wrongString=harmonicNodesPlan('guide',{...guide,string:'d3'});
  const midpoint=harmonicNodesPlan('transfer',{...transfer,node:'one-half'});
  assert.equal(wrongString.openMidi,50);
  close(wrongString.frequencyHz,3*hz(50));
  assert.equal(midpoint.frequencyHz,220);
  assert.equal(midpoint.mode,2);
  assert.equal(midpoint.partials[1].hz,440,'a higher midpoint mode can occur without being the lowest');
  assert.equal(harmonicNodesPlan('guide',{...guide,node:null}),null);
  assert.equal(harmonicNodesPlan('guide',{...guide,string:null}),null);
});

test('all forty physical choices schedule only compatible partials on exact integer 48 kHz frames',()=>{
  let count=0;
  for(const [id,{options}] of Object.entries(HARMONIC_NODES_CASES)){
    for(const str of options.string)for(const node of options.node){
      count++;
      const result=harmonicNodesPlan(id,{string:str.id,node:node.id,pitch:null});
      assert.deepEqual([result.sampleRate,result.frameCount,result.onsetFrame,result.releaseFrame,result.endFrame],
        [48000,57600,2400,45600,50400]);
      assert.deepEqual(result.partials.map(p=>[p.multiple,p.peak,p.attackFrame,p.settleFrame,p.settleGain]),[
        [1,.16,2688,19200,.10],
        [2,.048,2592,12000,.014],
        [3,.024,2544,8400,.0045],
      ]);
      for(const p of result.partials){
        assert.equal(supportsHarmonicAt(result.mode*p.multiple,node.numerator,node.denominator),true);
        close(p.hz,result.frequencyHz*p.multiple);
        assert.ok(result.onsetFrame<p.attackFrame&&p.attackFrame<p.settleFrame&&
          p.settleFrame<p.releaseFrame&&p.releaseFrame<p.endFrame&&p.endFrame<result.frameCount);
        assert.ok(p.hz<result.sampleRate/2&&p.peak>p.settleGain&&p.settleGain>0);
      }
    }
  }
  assert.equal(count,40);
});

test('draft edits are immutable, isolated to a station and invalid IDs never become valid',()=>{
  const blank=createHarmonicNodesDraft();
  assert.ok(Object.isFrozen(blank));
  const one=writeHarmonicNodesDraft('guide',blank,'string','g3');
  assert.deepEqual(blank,{string:null,node:null,pitch:null});
  assert.deepEqual(one,{string:'g3',node:null,pitch:null});
  assert.equal(writeHarmonicNodesDraft('guide',one,'pitch','a4'),one);
  assert.equal(writeHarmonicNodesDraft('guide',one,'node','g3'),one);
  assert.equal(writeHarmonicNodesDraft('guide',one,'prototype','g3'),one);
  assert.equal(writeHarmonicNodesDraft('guide',one,'string','g3'),one);
  assert.deepEqual(writeHarmonicNodesDraft('guide',one,'string',null),blank);
  assert.equal(gradeHarmonicNodesDraft('constructor',guide).complete,false);
  let calls=0;
  const accessor={get string(){calls++;return 'g3';},node:'one-third',pitch:'d5'};
  assert.equal(gradeHarmonicNodesDraft('guide',accessor).complete,false);
  assert.equal(harmonicNodesPlan('guide',accessor),null);
  assert.equal(calls,0);
});
