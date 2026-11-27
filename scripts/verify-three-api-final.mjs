import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {Transaction,PublicKey} from '@solana/web3.js';
const owner='GDYS9ymaVQDLnE4fn4VUDwV6NAVBz5cH8YYDs92XzHbM',base='http://127.0.0.1:18787';
const activity=await fetch(base+'/activity?owner='+owner).then(r=>r.json());assert(Array.isArray(activity));
for(const asset of ['USDC','USDT','WSOL'])for(const label of ['Earn deposit','Earn withdrawal'])assert(activity.some(t=>t.asset===asset&&t.label===label&&t.status==='Confirmed'),asset+'/'+label);
const r=await fetch(base+'/build',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({owner,action:'refresh',asset:'USDT',protocol:'jupiter'})}).then(r=>r.json());assert(r.transaction,r.error);const t=Transaction.from(Buffer.from(r.transaction,'base64'));assert(t.instructions.at(-1).keys.some(k=>k.pubkey.equals(new PublicKey('Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'))));
await fs.writeFile('/private/tmp/bunny-three-final-smoke.json',JSON.stringify({activity,refreshAsset:'USDT',checks:['Six Earn activity labels use correct assets','Refresh instruction uses USDT mint'],passed:2},null,2));console.log('PASS activity for all three assets and refresh selected Jupiter mint');
