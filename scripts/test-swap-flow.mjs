import assert from 'node:assert/strict';
import {swapUnits,SWAP_DECIMALS} from './swap-logic.mjs';
import {Keypair,Transaction,VersionedTransaction} from '@solana/web3.js';
const key=Keypair.generate(),owner=key.publicKey.toBase58();
async function api(route,body){const r=await fetch('http://127.0.0.1:18787'+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));return d;}
await api('/fund',{owner});
async function submit(b){const tx=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?tx.sign([key]):tx.sign(key);return api('/submit',{...b,transaction:Buffer.from(tx.serialize()).toString('base64')});}
await submit(await api('/build',{owner,action:'setup'}));await submit(await api('/build',{owner,action:'deposit',asset:'USDC',protocol:'jupiter',amount:'100'}));
const invested=await api('/state?owner='+owner);
await assert.rejects(()=>api('/swap/quote',{owner,inputAsset:'USDC',outputAsset:'SOL',amount:'1000',slippageBps:50}),/spendable balance/);

for(const [inputAsset,outputAsset,amount] of [['USDC','WSOL','10'],['SOL','WSOL','0.1'],['WSOL','SOL','0.05'],['USDT','USDC','10'],['SOL','USDC','0.1'],['USDC','SOL','10']]){
 const before=await api('/state?owner='+owner);
 const quote=await api('/swap/quote',{owner,inputAsset,outputAsset,amount,slippageBps:50});console.log('quote',inputAsset,outputAsset,quote.outputAmount);
 const b=await api('/build',{owner,action:'swap',quoteId:quote.id});const tx=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?tx.sign([key]):tx.sign(key);
 const result=await api('/submit',{...b,transaction:Buffer.from(tx.serialize()).toString('base64')});const after=await api('/state?owner='+owner);
 if(inputAsset!=='SOL')assert.equal(BigInt(before.holdings[inputAsset].availableUnits)-BigInt(after.holdings[inputAsset].availableUnits),swapUnits(amount,SWAP_DECIMALS[inputAsset]));
 if(outputAsset!=='SOL')assert(BigInt(after.holdings[outputAsset].availableUnits)-BigInt(before.holdings[outputAsset].availableUnits)>=swapUnits(quote.minimumReceived,SWAP_DECIMALS[outputAsset]));
 assert.equal(after.positions.USDC.shares,invested.positions.USDC.shares);assert.equal(after.positions.USDC.principal,100);
 console.log('PASS',inputAsset,outputAsset,'minimum received and Earn untouched');
}
const state=await api('/state?owner='+owner);console.log('PASS final balances',JSON.stringify({owner,balances:state.balances,sol:state.sol}));
