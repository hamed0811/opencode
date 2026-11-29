'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {CHARACTERS,DEFAULT_AGENT_CHARACTERS,normalizeCharacterMap}=require('../agent-characters.cjs');
test('character catalog has eight distinct selectable shapes',()=>{assert.equal(CHARACTERS.length,8);assert.equal(new Set(CHARACTERS.map(x=>x.id)).size,8);});
test('character preferences reject unknown agents and character IDs',()=>{assert.deepEqual(normalizeCharacterMap({architect:'dragon',unknown:'robot',builder:'invalid'}),{architect:'dragon'});assert.equal(DEFAULT_AGENT_CHARACTERS.builder,'robot');});
