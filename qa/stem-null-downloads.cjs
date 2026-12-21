'use strict';
const {mkdtemp,realpath,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {isAbsolute,join,relative,sep}=require('node:path');

function contains(root,path){
 const rel=relative(root,path);
 return rel===''||(rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel));
}

// A fixture's downloaded WAVs are temporary artifacts, not source inputs.
// Own a fresh directory for each invocation and never remove a caller's parent.
async function withStemNullDownloads(checkout,run,{tempParent=tmpdir(),servedRoot=checkout}={}){
 const [source,served,temp]=await Promise.all([realpath(checkout),realpath(servedRoot),realpath(tempParent)]);
 if(contains(source,temp)||contains(served,temp))
  throw new Error('Stem studio download scratch must be outside the checkout and served tree');
 const directory=await mkdtemp(join(temp,'stem-null-downloads-'));
 let failed=false,bodyError;
 try{return await run(directory);}
 catch(error){failed=true;bodyError=error;throw error;}
 finally{
  try{await rm(directory,{recursive:true,force:true,maxRetries:3});}
  catch(error){
   if(failed)throw new AggregateError([bodyError,error],'Stem studio fixture and download cleanup both failed');
   throw error;
  }
 }
}

module.exports={withStemNullDownloads};
