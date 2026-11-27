// Disposable local-fork test: creates a fresh wallet and uses fake tokens only.
import {Keypair,Transaction,VersionedTransaction} from '@solana/web3.js';
import {createPrivateKey,sign} from 'node:crypto';
const protocol=process.argv[2]||'jupiter';if(!['jupiter','wasabi'].includes(protocol))throw Error('Choose jupiter or wasabi');
const owner=Keypair.generate(),address=owner.publicKey.toBase58(),base='http://127.0.0.1:18787';
async function api(route,body){const r=await fetch(base+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));return d;}
async function tx(action,extra={}){const b=await api('/build',{owner:address,action,...extra});const t=b.version===0?VersionedTransaction.deserialize(Buffer.from(b.transaction,'base64')):Transaction.from(Buffer.from(b.transaction,'base64'));b.version===0?t.sign([owner]):t.sign(owner);return api('/submit',{...b,transaction:Buffer.from(t.serialize()).toString('base64')});}
async function approve(action){const c=await api('/managed/challenge',{owner:address,action,...(action==='register'?{policy:{asset:'USDC',protocol,reserve:'0',minAmount:'10',maxAmount:'100'}}:{})});await tx(action==='register'?'delegate':'reclaim');const key=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),Buffer.from(owner.secretKey.slice(0,32))]),format:'der',type:'pkcs8'});return api('/managed/approve',{challengeId:c.id,signature:sign(null,Buffer.from(c.message),key).toString('base64')});}
const health=await api('/health');if(health.network!=='local-surfpool'||!health.ready)throw Error('Requires local Surfpool wallet API');
await api('/fund',{owner:address});await tx('setup');console.log('PASS isolated wallet funded and initialized');
const registered=await approve('register');if(!registered.active)throw Error('Registration not active');console.log('PASS owner proof + on-chain delegated agent');
await tx('fundManaged',{asset:'USDC',amount:'100'});console.log('PASS exact 100 USDC funded to smart wallet');
let deposited=false;for(let i=0;i<24;i++){await new Promise(r=>setTimeout(r,2500));const s=await api('/managed/status?owner='+address);if(s.lastSignature){deposited=true;console.log('PASS autonomous deposit',s.reason);break;}if(s.error)console.log('WORKER',s.error);}
if(!deposited)throw Error('Managed deposit did not complete');
const state=await api('/state?owner='+address);if(state.earn.mode!=='pro'||state.bankUsdc!==0||state.positions.USDC.assets<99)throw Error('Unexpected managed balances '+JSON.stringify({mode:state.earn.mode,bank:state.bankUsdc,assets:state.positions.USDC.assets}));
const revoked=await approve('revoke');if(revoked.active||revoked.status!=='revoked')throw Error('Revocation failed');const end=await api('/state?owner='+address);if(end.earn.mode!=='simple')throw Error('Owner agent not restored');
console.log('PASS bot stopped and owner restored on-chain');console.log(JSON.stringify({owner:address,assets:state.positions.USDC.assets,bank:state.bankUsdc,revoked:true}));
