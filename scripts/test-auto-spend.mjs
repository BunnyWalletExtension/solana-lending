import assert from 'node:assert/strict';
import {Keypair,Transaction,VersionedTransaction,TransactionMessage,Connection,SystemProgram} from '@solana/web3.js';
import {createPrivateKey,sign} from 'node:crypto';
const c=new Connection('http://127.0.0.1:18999','confirmed'),key=Keypair.generate(),owner=key.publicKey.toBase58(),recipient=Keypair.generate().publicKey.toBase58();
async function api(route,body){const r=await fetch('http://127.0.0.1:18787'+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));return d;}
async function submit(b){const t=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?t.sign([key]):t.sign(key);return api('/submit',{...b,transaction:Buffer.from(t.serialize()).toString('base64')});}
async function tx(action,extra={}){return submit(await api('/build',{owner,action,...extra}));}
async function payment(asset,amount){const p=await api('/spend/preview',{owner,asset,amount,to:recipient});const b=await api('/build',{owner,action:'send',asset,amount,to:recipient,spendQuoteId:p.id});await submit(b);return p;}
await api('/fund',{owner});await tx('setup');await tx('deposit',{asset:'USDC',protocol:'jupiter',amount:'990'});
const initial=await api('/state?owner='+owner);assert.equal(initial.holdings.USDC.available,10);assert(initial.holdings.USDC.spendable>999);
const send=await payment('USDC','20');assert.equal(send.fromWallet,'10.000000');assert.equal(send.fromEarn,'10.000000');
let r=await api('/state?owner='+recipient);assert.equal(r.holdings.USDC.available,20);console.log('PASS send: wallet + auto-redeemed Earn, recipient received exact 20 USDC');
const q=await api('/swap/quote',{owner,inputAsset:'USDC',outputAsset:'WSOL',amount:'10',slippageBps:50});assert.equal(q.funding.fromEarn,'10.000000');await tx('swap',{quoteId:q.id});
let s=await api('/state?owner='+owner);assert(s.balances.WSOL>1);assert(s.positions.USDC.assets<971);console.log('PASS atomic auto-redeem + Raydium swap');
await tx('fundManaged',{asset:'USDT',amount:'20'});const bank=await payment('USDT','990');assert.equal(bank.fromWallet,'980.000000');assert.equal(bank.fromSmartWallet,'10.000000');console.log('PASS smart-wallet idle balance is spendable without manual withdrawal');
const challenge=await api('/managed/challenge',{owner,action:'register',policy:{mode:'full'}});await tx('delegate');
const pk=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),Buffer.from(key.secretKey.slice(0,32))]),format:'der',type:'pkcs8'});
await api('/managed/approve',{challengeId:challenge.id,signature:sign(null,Buffer.from(challenge.message),pk).toString('base64')});
await payment('USDC','5');s=await api('/state?owner='+owner);assert.equal(s.earn.mode,'pro');r=await api('/state?owner='+recipient);assert.equal(r.balances.USDC,25);console.log('PASS owner can spend from Earn while Pro remains enabled');
// A deliberately failing final instruction must roll back the preceding withdrawal and payment.
const before=await api('/state?owner='+owner),p=await api('/spend/preview',{owner,asset:'USDC',amount:'3',to:recipient});const b=await api('/build',{owner,action:'send',asset:'USDC',amount:'3',to:recipient,spendQuoteId:p.id});
const t=VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')),tables=await Promise.all(t.message.addressTableLookups.map(async x=>(await c.getAddressLookupTable(x.accountKey)).value));
const message=TransactionMessage.decompile(t.message,{addressLookupTableAccounts:tables});message.instructions.push(SystemProgram.transfer({fromPubkey:key.publicKey,toPubkey:key.publicKey,lamports:1000000000000}));const failing=new VersionedTransaction(message.compileToV0Message(tables));failing.sign([key]);
await assert.rejects(()=>api('/submit',{...b,transaction:Buffer.from(failing.serialize()).toString('base64')}));const after=await api('/state?owner='+owner);assert.equal(after.positions.USDC.shares,before.positions.USDC.shares);assert.equal(after.holdings.USDC.availableUnits,before.holdings.USDC.availableUnits);console.log('PASS failed transaction leaves Earn and wallet balances unchanged');
console.log(JSON.stringify({owner,recipient,mode:after.earn.mode,remainingEarn:after.positions.USDC.assets}));
