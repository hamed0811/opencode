'use strict';
const CHARACTERS = Object.freeze([
 {id:'robot',name:'ربات',shape:'robot',color:'#55c7c0'},
 {id:'human',name:'انسان',shape:'human',color:'#8b9cf6'},
 {id:'cat',name:'گربه',shape:'cat',color:'#f0a35e'},
 {id:'fox',name:'روباه',shape:'fox',color:'#ef846c'},
 {id:'owl',name:'جغد',shape:'owl',color:'#b69bf3'},
 {id:'alien',name:'فضایی',shape:'alien',color:'#79c98b'},
 {id:'orb',name:'گوی هوشمند',shape:'orb',color:'#61a8e8'},
 {id:'dragon',name:'اژدها',shape:'dragon',color:'#d47cbb'}
]);
 const DEFAULT_AGENT_CHARACTERS=Object.freeze({architect:'owl',builder:'robot',critic:'fox',orchestrator:'orb'});
 const KNOWN_AGENT_IDS=new Set(Object.keys(DEFAULT_AGENT_CHARACTERS));
function isCharacterId(value){return CHARACTERS.some(item=>item.id===value);}
function normalizeCharacterMap(value={}) {
 const result={};
 for(const [agentId,characterId] of Object.entries(value||{})){
  if(KNOWN_AGENT_IDS.has(agentId)&&isCharacterId(characterId))result[agentId]=characterId;
 }
 return result;
}
module.exports={CHARACTERS,DEFAULT_AGENT_CHARACTERS,isCharacterId,normalizeCharacterMap};
