// Disposable Surfpool test. Creates its own key; never reads an owner's vault.
import assert from 'node:assert/strict';
import {Keypair,Transaction,VersionedTransaction} from '@solana/web3.js';
const key=Keypair.generate(),owner=key.publicKey.toBase58(),base='http://127.0.0.1:18787';
async function api(route,body){const r=await fetch(base+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(d.error);return d;}
async function tx(action,extra={}){const b=await api('/build',{owner,action,...extra});const t=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?t.sign([key]):t.sign(key);return api('/submit',{...b,transaction:Buffer.from(t.serialize()).toString('base64')});}
assert.equal((await api('/health')).network,'local-surfpool');await api('/fund',{owner});await tx('setup');
const before=await api('/state?owner='+owner);assert.equal(before.holdings.USDC.totalUnits,'1000000000');
await tx('deposit',{asset:'USDC',protocol:'jupiter',amount:'100'});
const deposited=await api('/state?owner='+owner);assert.equal(deposited.holdings.USDC.available,900);assert(deposited.holdings.USDC.earn>99.99);assert(deposited.holdings.USDC.total>999.99);assert(deposited.holdings.USDC.total<1000.01);
console.log('PASS deposit 100 remains in total owned assets, available balance 900');
await api('/advance',{days:1});await tx('refresh',{asset:'USDC',protocol:'jupiter'});
const accrued=await api('/state?owner='+owner);assert(accrued.holdings.USDC.earn>deposited.holdings.USDC.earn);assert(accrued.holdings.USDC.total>deposited.holdings.USDC.total);assert.equal(accrued.holdings.USDC.available,900);
console.log('PASS actual protocol rate update increases Earn and Assets together');
console.log(JSON.stringify({owner,available:accrued.holdings.USDC.available,earnBefore:deposited.holdings.USDC.earn,earnAfter:accrued.holdings.USDC.earn,totalAfter:accrued.holdings.USDC.total,profit:accrued.holdings.USDC.unrealizedProfit}));
