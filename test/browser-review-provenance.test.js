import {test} from 'node:test';
import assert from 'node:assert/strict';
import provenance from '../qa/browser-review-provenance.cjs';

const anchor={commit:'a'.repeat(40),tree:'b'.repeat(40),clean:true};

test('review probe records actual browser version and rejects a changed or dirty checkout',async()=>{
  let current=anchor, launches=[], closes=0;
  const result=await provenance.probe('/frozen',{QA_BROWSER:'webkit',BROWSER_EXECUTABLE:'/wk'},{
    snapshot:()=>current,playwright:{webkit:{launch:async opt=>{
      launches.push(opt);return{version:()=> '26.5',close:async()=>{closes++;}};
    }}}
  });
  assert.deepEqual(launches,[{headless:true,executablePath:'/wk'}]);
  assert.equal(closes,1);
  assert.deepEqual(result.provenance,{...anchor,engine:'webkit',engineVersion:'26.5'});
  result.ensureUnchanged();
  current={...anchor,tree:'d'.repeat(40)};
  assert.throws(result.ensureUnchanged,/changed/);
  current={...anchor,clean:false};
  assert.throws(result.ensureUnchanged,/changed/);
  await assert.rejects(provenance.probe('/frozen',{}, {snapshot:()=>current}), /clean checkout/);
});

test('snapshot validates Git object formats and keeps untracked evidence out of source checkout',()=>{
  const calls=[];
  assert.deepEqual(provenance.snapshot('/frozen', args=> {
    calls.push(args);
    return args[0]==='status'?'':(args.at(-1)==='HEAD^{commit}'?anchor.commit:anchor.tree)+'\n';
  }),anchor);
  assert.ok(calls[2].includes('--untracked-files=all'));
  assert.throws(()=>provenance.snapshot('/frozen',()=> 'not-a-commit'),/format/);
});
