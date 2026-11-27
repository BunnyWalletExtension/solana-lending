import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Connection,PublicKey} from '@solana/web3.js';
const c=new Connection('http://127.0.0.1:19999','confirmed'),owner=new PublicKey('GDYS9ymaVQDLnE4fn4VUDwV6NAVBz5cH8YYDs92XzHbM');
const tokens={USDC:{mint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',decimals:6},USDT:{mint:'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',decimals:6},WSOL:{mint:'So11111111111111111111111111111111111111112',decimals:9}};
const result={owner:owner.toBase58(),rpc:c.rpcEndpoint,at:new Date().toISOString(),transactions:[]};
for(const sig of await c.getSignaturesForAddress(owner,{limit:25})){
 const raw=await c.getTransaction(sig.signature,{maxSupportedTransactionVersion:0});const logs=raw?.meta?.logMessages?.join('\n')||'';const match=logs.match(/Instruction: (DepositTo|WithdrawFrom)(Jupiter|Save|Wasabi)/);if(!match)continue;
 assert(!raw.meta.err);const asset=Object.entries(tokens).map(([symbol,t])=>{const amount=items=>items.filter(x=>x.owner===owner.toBase58()&&x.mint===t.mint).reduce((n,x)=>n+BigInt(x.uiTokenAmount.amount),0n);return {symbol,delta:Number(amount(raw.meta.postTokenBalances||[])-amount(raw.meta.preTokenBalances||[]))/10**t.decimals};}).find(x=>x.delta!==0);
 result.transactions.push({signature:sig.signature,protocol:match[2].toLowerCase(),action:match[1]==='DepositTo'?'deposit':'withdraw',asset:asset.symbol,delta:asset.delta,slot:raw.slot,fee:raw.meta.fee});
 await fs.writeFile('/private/tmp/bunny-three-txs/'+sig.signature+'.json',JSON.stringify(raw,null,2));
}
for(const [protocol,asset,deposit,withdraw]of [['jupiter','USDC',10,4],['save','USDT',10,4],['wasabi','WSOL',.1,.04]])for(const [action,delta]of [['deposit',-deposit],['withdraw',withdraw]])assert(result.transactions.some(t=>t.protocol===protocol&&t.asset===asset&&t.action===action&&Math.abs(t.delta-delta)<1e-9),`Missing UI proof ${protocol}/${asset}/${action}`);
result.state=await fetch('http://127.0.0.1:18787/state?owner='+owner).then(r=>r.json());
assert.equal(result.state.positions.USDC.protocol,'jupiter');assert.equal(result.state.positions.USDT.protocol,'save');assert.equal(result.state.positions.WSOL.protocol,'wasabi');
assert.equal(result.state.balances.USDC,994);assert.equal(result.state.balances.USDT,994);assert.equal(result.state.balances.WSOL,.94);
await fs.writeFile('/private/tmp/bunny-three-ui-evidence.json',JSON.stringify(result,null,2));console.log(result.transactions);console.log('PASS six UI transactions and three concurrent token positions');
