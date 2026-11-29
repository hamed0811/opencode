'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {normalizeUrl,calculateIndicators}=require('../market/mt5-client.cjs');
test('MT5 bridge accepts loopback only',()=>{assert.equal(normalizeUrl('http://127.0.0.1:8765'),'http://127.0.0.1:8765');assert.throws(()=>normalizeUrl('https://example.com'),/mt5_bridge_loopback_only/);assert.throws(()=>normalizeUrl('http://192.168.1.5:8765'),/mt5_bridge_loopback_only/);});
test('indicators calculate from OHLC bars',()=>{const bars=Array.from({length:60},(_,i)=>({open:100+i,high:102+i,low:99+i,close:101+i,time:1700000000+i}));const x=calculateIndicators(bars);assert.ok(x.ema20>x.ema50);assert.equal(x.trend,'bullish');assert.equal(x.rsi14,100);});
test('indicators reject insufficient bars',()=>assert.throws(()=>calculateIndicators([{close:1}]),/mt5_not_enough_bars/));
