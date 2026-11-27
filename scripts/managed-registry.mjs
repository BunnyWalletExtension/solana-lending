import {randomUUID,createPublicKey,verify} from 'node:crypto';
import {validateOwner,toUnits,formatUnits,planDeposit,TOKENS} from './engine.mjs';
function publicBytes(address){validateOwner(address);const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const c of address)n=n*58n+BigInt(alphabet.indexOf(c));const bytes=Buffer.alloc(32);for(let i=31;i>=0;i--){bytes[i]=Number(n&255n);n>>=8n;}return bytes;}
export function verifyOwnerProof(owner,message,signature){
 if(typeof signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(signature))return false;
 try{return verify(null,Buffer.from(message),createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),publicBytes(owner)]),format:'der',type:'spki'}),Buffer.from(signature,'base64'));}catch{return false;}
}
export function managedPolicy(value){
 if(value?.mode==='full'){if(Object.keys(value).length!==1)throw Error('Full management has no configurable limits');return {mode:'full'};}
 if(!value||Object.keys(value).some(k=>!['asset','protocol','reserve','minAmount','maxAmount'].includes(k)))throw Error('Invalid management policy');
 const {asset,protocol,reserve,minAmount,maxAmount}=value;
 if(!Object.hasOwn(TOKENS,asset)||!['jupiter','wasabi'].includes(protocol)||(asset==='USDT'&&protocol==='wasabi'))throw Error('Unsupported asset/protocol');
 const decimals=TOKENS[asset],r=toUnits(reserve,decimals),min=toUnits(minAmount,decimals),max=toUnits(maxAmount,decimals);
 if(min<=0n||max<min||max>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid management limits');
 return {asset,protocol,reserve:formatUnits(r,decimals),minAmount:formatUnits(min,decimals),maxAmount:formatUnits(max,decimals)};
}
/** Uses the BOT's signer through adapter callbacks; never stores the owner's key. */
export function createManagedRegistry({agent,programId,readState,confirmAgent,deposit,clock=Date.now,initial=[],persist=async()=>{},intervalMs=10000}){
 const challenges=new Map(),records=new Map(),busy=new Set();let scanning=false;
 for(const r of initial){try{validateOwner(r.owner);if(r.agent!==agent||r.programId!==programId)continue;records.set(r.owner,{...r,policy:managedPolicy(r.policy)});}catch{}}
 const flush=()=>persist([...records.values()]);
 function challenge({owner,action,policy}){
  validateOwner(owner);if(!['register','revoke'].includes(action))throw Error('Unsupported registration action');
  for(const [id,c] of challenges)if(c.expiresAt<=clock())challenges.delete(id);
  if(challenges.size>=100)throw Error('Too many pending registrations');
  const normalized=action==='register'?managedPolicy(policy):null;
  const c={id:randomUUID(),owner,action,policy:normalized,agent,programId,network:'local-surfpool',expiresAt:clock()+120000};
  c.message='BunnyWallet managed smart wallet authorization\n'+JSON.stringify(c);
  challenges.set(c.id,c);return structuredClone(c);
 }
 async function approve({challengeId,signature}){
  const c=challenges.get(challengeId);if(!c||c.expiresAt<=clock())throw Error('Registration challenge expired');
  if(!verifyOwnerProof(c.owner,c.message,signature))throw Error('Wallet signature does not match');
  if(busy.has(c.owner))throw Error('Wallet operation already in progress');
  challenges.delete(challengeId);busy.add(c.owner);
  try{
   if(c.action==='revoke'){
    const old=records.get(c.owner);if(old){records.set(c.owner,{...old,active:false,status:'revocation_pending',updatedAt:clock()});await flush();}
   }
   await confirmAgent(c.owner,c.action==='register');
   const state=await readState(c.owner,c.policy?.asset||records.get(c.owner)?.policy.asset||'USDC');
   if(state.pendingSwitch||state.agent!==(c.action==='register'?agent:c.owner))throw Error('Agent change has not confirmed on-chain');
   if(c.action==='register'){
    const record={owner:c.owner,agent,programId,policy:c.policy,active:true,status:'active',registeredAt:clock(),updatedAt:clock(),lastRunAt:0,lastSignature:null,error:null};
    records.set(c.owner,record);try{await flush();}catch(e){record.active=false;record.status='storage_error';throw e;}return structuredClone(record);
   }
   const old=records.get(c.owner);const record={...(old||{owner:c.owner,agent,programId}),active:false,status:'revoked',updatedAt:clock(),error:null};records.set(c.owner,record);try{await flush();}catch(e){record.active=false;record.status='storage_error';throw e;}return structuredClone(record);
  }finally{busy.delete(c.owner);}
 }
 async function fullTick(record){
  record.scannedAt=clock();record.lastRunAt=clock();record.error=null;record.tokens={};const completed=[],errors=[];
  for(const asset of Object.keys(TOKENS)){
   try{
    const state=await readState(record.owner,asset);
    if(state.agent!==agent||state.pendingSwitch){record.status='paused_on_chain';record.error='Agent is not active or a mode change is pending';return;}
    if(typeof state.bankAmountUnits!=='string'||!/^\d+$/.test(state.bankAmountUnits))throw Error('Invalid smart-wallet balance');
    const amount=BigInt(state.bankAmountUnits),protocol=state.positionProtocol||'jupiter';
    record.tokens[asset]={balanceUnits:amount.toString(),protocol};
    if(amount===0n)continue;
    if(!['jupiter','wasabi'].includes(protocol)||state.markets?.[protocol]?.available!==true)throw Error('Market unavailable; funds remain in smart wallet');
    // Persist before sending. Full mode uses the exact entire bank ATA balance.
    record.reason='Managing all supported balances';await flush();
    const result=await deposit(record.owner,asset,protocol,amount);
    record.lastSignature=result.signature;record.tokens[asset].signature=result.signature;record.updatedAt=clock();completed.push(`${formatUnits(amount,TOKENS[asset])} ${asset}`);
   }catch(e){const message='Deposit unavailable. Funds remain in your smart wallet.';errors.push(`${asset}: ${message}`);record.tokens[asset]={...record.tokens[asset],error:message,errorCode:e.message.match(/Error Code: (\w+)/)?.[1]||null};}
  }
  record.status='active';record.error=errors.length?errors.join('; '):null;
  record.reason=completed.length?`Deposited ${completed.join(' · ')}`:'Watching all smart-wallet balances';await flush();
 }
 async function tick(){
  if(scanning)return;scanning=true;
  try{for(const record of records.values()){
   if(!record.active||busy.has(record.owner)||clock()-record.lastRunAt<(record.policy.mode==='full'?10000:30000))continue;
   busy.add(record.owner);
   try{
    if(record.policy.mode==='full'){await fullTick(record);continue;}
    const state=await readState(record.owner,record.policy.asset);
    if(state.agent!==agent||state.pendingSwitch){record.status='paused_on_chain';record.error='Agent is not active or a mode change is pending';continue;}
    if(state.positionProtocol&&state.positionProtocol!==record.policy.protocol){record.error='Withdraw the existing token position before changing protocols';continue;}
    if(state.markets?.[record.policy.protocol]?.available!==true){record.error='Selected market unavailable';continue;}
    if(typeof state.bankAmountUnits!=='string'||!/^\d+$/.test(state.bankAmountUnits))throw Error('Invalid smart-wallet balance');
    const d=TOKENS[record.policy.asset],p=record.policy;
    const amount=planDeposit(BigInt(state.bankAmountUnits),toUnits(p.reserve,d),toUnits(p.minAmount,d),toUnits(p.maxAmount,d));
    record.status='active';record.error=null;record.scannedAt=clock();
    if(!amount){record.reason='Waiting for funds in smart wallet';continue;}
    record.lastRunAt=clock();record.reason='Depositing from smart wallet';await flush();
    const result=await deposit(record.owner,p.asset,p.protocol,amount);
    record.lastSignature=result.signature;record.reason=`Deposited ${formatUnits(amount,d)} ${p.asset}`;record.updatedAt=clock();await flush();
   }catch(e){record.error=e.message;record.lastRunAt=clock();await flush();}
   finally{busy.delete(record.owner);}
  }}finally{scanning=false;}
 }
 const timer=intervalMs>0?setInterval(()=>{void tick().catch(()=>{});},intervalMs):null;timer?.unref();
 return {challenge,approve,tick,status(owner){validateOwner(owner);return structuredClone(records.get(owner)||{owner,active:false,status:'not_registered'});},config(){return {agent,programId,network:'local-surfpool',scope:'smart-wallet-agent',policyEnforcedOnChain:false,ownerWalletAutoDebit:false};},close(){if(timer)clearInterval(timer);},};
}
