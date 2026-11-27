import {randomUUID} from 'node:crypto';

export const TOKENS={USDC:6,USDT:6,WSOL:9};
const PROTOCOLS=['jupiter','save','wasabi'];
export function toUnits(value,decimals){
  if(typeof value!=='string'||!new RegExp(`^\\d{1,12}(\\.\\d{1,${decimals}})?$`).test(value))throw Error('Invalid token amount');
  const [whole,fraction='']=value.split('.');
  return BigInt(whole)*10n**BigInt(decimals)+BigInt(fraction.padEnd(decimals,'0'));
}
export function formatUnits(value,decimals){const scale=10n**BigInt(decimals);return `${value/scale}.${String(value%scale).padStart(decimals,'0')}`;}
export function planDeposit(balance,reserve,minimum,maximum){const available=balance>reserve?balance-reserve:0n;const amount=available<maximum?available:maximum;return amount>=minimum?amount:0n;}
export function validateOwner(owner){
  if(typeof owner!=='string'||!/[1-9A-HJ-NP-Za-km-z]{32,44}/.test(owner)||owner.length<32||owner.length>44)throw Error('Invalid wallet address');
  let n=0n;const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  for(const c of owner){const digit=alphabet.indexOf(c);if(digit<0)throw Error('Invalid wallet address');n=n*58n+BigInt(digit);}
  let bytes=0;for(let v=n;v>0n;v>>=8n)bytes++;
  if(bytes+(owner.match(/^1*/)?.[0].length||0)!==32)throw Error('Invalid wallet address');
  return owner;
}
/** Decisions only: readWallet is a public-data adapter, never a signing wallet. */
export function createBalanceBot({readWallet,clock=Date.now,intervalMs=10000,ttlMs=1800000,maxWatches=100,proposalMs=60000}){
  const watches=new Map();let scanning=false;
  const view=w=>structuredClone({enabled:true,owner:w.owner,asset:w.asset,protocol:w.protocol,reserve:w.reserve,minAmount:w.minAmount,maxAmount:w.maxAmount,scannedAt:w.scannedAt,error:w.error,reason:w.reason,proposal:w.proposal});
  async function scan(w){
    try{
      const state=await readWallet(w.owner,w.asset);
      if(watches.get(w.owner)!==w)return;
      if(typeof state.amountUnits!=='string'||!/^\d+$/.test(state.amountUnits)||!Number.isSafeInteger(state.solLamports)||state.solLamports<0)throw Error('Invalid balance response');
      const balance=BigInt(state.amountUnits);
      w.proposal=null;
      if(state.mode!=='simple')w.reason='Approval bot requires owner-managed mode';
      else if(state.pendingSwitch)w.reason='Wait for the pending agent change';
      else if(state.positionProtocol&&state.positionProtocol!==w.protocol)w.reason='Withdraw the existing position before changing protocols';
      else if(state.markets?.[w.protocol]?.available!==true)w.reason=state.markets?.[w.protocol]?.reason||'Selected market is unavailable';
      else if(state.solLamports<10000000)w.reason='Keep at least 0.01 SOL for network fees';
      else{
        const amount=planDeposit(balance,w.reserveUnits,w.minUnits,w.maxUnits);
        w.reason=amount?'Awaiting wallet approval':'Balance below deposit threshold';
        if(amount){
          const formatted=formatUnits(amount,w.decimals),balanceText=formatUnits(balance,w.decimals),prior=w.previous;
          w.proposal=prior&&prior.amount===formatted&&prior.balance===balanceText&&clock()<prior.expiresAt?prior:{id:randomUUID(),owner:w.owner,asset:w.asset,protocol:w.protocol,amount:formatted,balance:balanceText,createdAt:clock(),expiresAt:clock()+proposalMs};
        }
      }
      w.previous=w.proposal;w.error=null;
    }catch(e){w.error=e.message;w.proposal=null;w.previous=null;w.reason='Scan failed; no deposit proposed';}
    w.scannedAt=new Date(clock()).toISOString();
  }
  async function scanAll(){
    if(scanning)return;scanning=true;
    try{for(const w of watches.values()){if(clock()-w.touchedAt>=ttlMs){watches.delete(w.owner);continue;}await scan(w);}}
    finally{scanning=false;}
  }
  const timer=intervalMs>0?setInterval(()=>{void scanAll();},intervalMs):null;timer?.unref();
  return {
    async configure(body){
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid bot configuration');
      const allowed=['owner','enabled','asset','protocol','reserve','minAmount','maxAmount'];
      if(Object.keys(body).some(k=>!allowed.includes(k)))throw Error('Only public wallet address and policy fields are accepted');
      const owner=validateOwner(body.owner);
      if(body.enabled===false){watches.delete(owner);return {enabled:false};}
      if(body.enabled!==true||!Object.hasOwn(TOKENS,body.asset)||!PROTOCOLS.includes(body.protocol))throw Error('Unsupported bot asset or protocol');
      if(body.protocol==='wasabi'&&body.asset==='USDT')throw Error('Wasabi has no USDT vault');
      if(!watches.has(owner)&&watches.size>=maxWatches)throw Error('Bot watch limit reached');
      const decimals=TOKENS[body.asset],reserveUnits=toUnits(body.reserve,decimals),minUnits=toUnits(body.minAmount,decimals),maxUnits=toUnits(body.maxAmount,decimals);
      if(minUnits<=0n||maxUnits<minUnits||maxUnits>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid bot limits');
      const w={...body,owner,decimals,reserveUnits,minUnits,maxUnits,touchedAt:clock(),proposal:null,previous:null};
      watches.set(owner,w);await scan(w);
      return watches.get(owner)===w?view(w):{enabled:false};
    },
    status(owner){validateOwner(owner);const w=watches.get(owner);if(!w)return {enabled:false};if(clock()-w.touchedAt>=ttlMs){watches.delete(owner);return {enabled:false};}w.touchedAt=clock();return view(w);},
    scanAll,
    close(){if(timer)clearInterval(timer);watches.clear();},
    get watchCount(){return watches.size;},
  };
}
