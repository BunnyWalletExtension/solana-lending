import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Connection,Keypair,VersionedTransaction,Transaction} from '@solana/web3.js';
const base=process.env.TEST_API||'http://127.0.0.1:18887',c=new Connection(process.env.TEST_RPC||'http://127.0.0.1:19999','confirmed');
const result={api:base,rpc:c.rpcEndpoint,at:new Date().toISOString(),checks:[]};
async function api(path,body){const r=await fetch(base+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});const v=await r.json();if(!r.ok)throw Error(v.error);return v;}
async function tx(k,action,extra={}){const b=await api('/build',{owner:k.publicKey.toBase58(),action,...extra});const t=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?t.sign([k]):t.sign(k);const {signature}=await api('/submit',{transaction:Buffer.from(t.serialize()).toString('base64'),blockhash:b.blockhash,lastValidBlockHeight:b.lastValidBlockHeight});const raw=await c.getTransaction(signature,{maxSupportedTransactionVersion:0});assert(raw&&!raw.meta.err);await fs.mkdir('/private/tmp/bunny-three-txs',{recursive:true});await fs.writeFile('/private/tmp/bunny-three-txs/'+signature+'.json',JSON.stringify(raw,null,2));return signature;}
async function check(name,fn){try{const v=await fn();result.checks.push({name,status:'PASS',...v});console.log('PASS',name);}catch(e){result.checks.push({name,status:'FAIL',error:e.message});console.log('FAIL',name,e.message);}finally{await fs.writeFile('/private/tmp/bunny-three-api-results.json',JSON.stringify(result,null,2));}}
for(const protocol of ['jupiter','save','wasabi']){
 if(process.env.ONLY_PROTOCOL&&protocol!==process.env.ONLY_PROTOCOL)continue;
 const k=Keypair.generate(),owner=k.publicKey.toBase58(),state=()=>api('/state?owner='+owner);
 await check(protocol+' faucet + setup',async()=>{const funded=await api('/fund',{owner});assert.equal(funded.balances.USDT,1000);assert.equal(funded.balances.WSOL,1);const signature=await tx(k,'setup');return {owner,signature};});
 for(const asset of protocol==='wasabi'?['USDC','WSOL']:['USDC','USDT','WSOL']){
 const n=asset==='WSOL'?.1:10,withdraw=n*.4;
 await check(`${protocol}/${asset} API deposit`,async()=>{const before=await state();const signature=await tx(k,'deposit',{protocol,asset,amount:String(n)});const after=await state();assert(Math.abs(before.balances[asset]-after.balances[asset]-n)<1e-8);assert.equal(after.positions[asset].protocol,protocol);assert.equal(after.positions[asset].principal,n);return {owner,signature,position:after.positions[asset]};});
 await check(`${protocol}/${asset} API withdraw`,async()=>{const before=await state();const signature=await tx(k,'withdraw',{protocol,asset,amount:withdraw.toFixed(asset==='WSOL'?9:6)});const after=await state();assert(Math.abs(after.balances[asset]-before.balances[asset]-withdraw)<1e-8);assert(after.positions[asset].assets>0&&after.positions[asset].assets<before.positions[asset].assets);return {owner,signature,before:before.positions[asset],after:after.positions[asset]};});
 }
 await check(protocol+' rejects switching an occupied token to another protocol',async()=>{const before=await state();await assert.rejects(()=>api('/build',{owner,action:'deposit',asset:'USDC',protocol:protocol==='jupiter'?'save':'jupiter',amount:'1'}),/Withdraw the existing position/);const after=await state();assert.deepEqual(after.balances,before.balances);return {owner};});
 await check(protocol+' rejects invalid decimals',async()=>{await assert.rejects(()=>api('/build',{owner,action:'deposit',asset:'USDC',protocol,amount:'0.0000001'}),/Too many decimals/);return {owner};});
 if(protocol==='wasabi')await check('Wasabi USDT unavailable',async()=>{await assert.rejects(()=>api('/build',{owner,action:'deposit',asset:'USDT',protocol,amount:'1'}),/no USDT vault/);return {owner};});
}
console.log(JSON.stringify({passed:result.checks.filter(x=>x.status==='PASS').length,failed:result.checks.filter(x=>x.status==='FAIL').length}));
