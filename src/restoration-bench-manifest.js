import {ROOMS,FRAMES,RATE,CHANNELS} from './restoration-bench-model.js';
const project='https://opengoldbergvariations.org/';
const creator='https://kimikoishizaka.bandcamp.com/album/j-s-bach-open-goldberg-variations-bwv-988-piano#about';
const scope='Educational derivative of the exact CC0 audio track only; not the whole release page, art or extras.';
const sources=Object.freeze({
  guided:{name:'Aria',archive:'https://commons.wikimedia.org/w/index.php?title=File:Goldberg_Variations_01_Aria.ogg&oldid=1090765086',
    sourceOriginalSha256:'70e465253efee94dada9e0f545b7eda68966d8744ba6d1bf64a2d081fc65a1f3',excerptSeconds:[2,9.5]},
  transfer:{name:'Variatio 1 a 1 Clav.',archive:'https://commons.wikimedia.org/w/index.php?title=File:Goldberg_Variations_02_Variatio_1_a_1_Clav.ogg&oldid=1087540073',
    sourceOriginalSha256:'1405d704611bcdeecbe74dfccfe3e60db3b34c55dd858b520f1bbccb33cdff57',excerptSeconds:[1.25,8.75]},
});
export const restoredName=room=>'overtone-restored-'+room.id+'.wav';
export function restorationManifest({room,options,patches,rawBytes,sha256,score}){
  const exact=ROOMS[room?.id],source=sources[room?.id];
  const size=44+FRAMES*CHANNELS*2;
  if(!exact||!source||room!==exact||!score?.passed||typeof sha256!=='string'||!/^[0-9a-f]{64}$/.test(sha256)||
    !Number.isSafeInteger(rawBytes)||rawBytes!==size||!options||!Array.isArray(patches))throw Error('Incomplete educational restoration evidence');
  return {
    schema:'overtone-restoration-provenance/v1',educationalSimulation:true,
    audio:{name:restoredName(room),sha256,bytes:rawBytes,encoding:'PCM S16LE',sampleRateHz:RATE,channels:CHANNELS,frames:FRAMES},
    origin:{work:'Goldberg Variations, BWV 988',part:source.name,composer:'Johann Sebastian Bach',
      performer:'Kimiko Ishizaka',releaseYear:2012,projectUrl:project,creatorDeclaration:creator,
      license:{id:'CC0-1.0',url:'https://creativecommons.org/publicdomain/zero/1.0/',scope},
      archivalFileRecord:source.archive,archiveOggSha256:source.sourceOriginalSha256,
      cleanExcerptWavSha256:room.sha256,excerptSeconds:source.excerptSeconds},
    alterations:{originalRecordingFaultsAsserted:false,
      controlledInputFaults:{humHz:room.hum,clickSeconds:room.clicks.map(x=>x.time)},
      attemptedProcessing:{...options,windows:[...options.windows]},actualClickPatchFrames:patches.map(x=>x.frame)},
    validated:{humDb:score.hum,clickDb:score.click,musicDb:score.music,attackDb:score.attack,
      context:'compared with a known clean excerpt in a controlled educational exercise'},
  };
}
