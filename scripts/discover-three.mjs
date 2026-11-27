import fs from 'node:fs/promises';
import {Connection,PublicKey,Keypair} from '@solana/web3.js';
import {ReserveLayout} from '@solendprotocol/solend-sdk/state/reserve.js';
import * as anchor from '@coral-xyz/anchor';
import {getDepositContext} from '@jup-ag/lend/earn';
const c=new Connection('http://127.0.0.1:19999','confirmed');
const widl=JSON.parse(await fs.readFile('sdk/protocol/wasabi/wasabi.json'));
const w=new anchor.Program(widl,new anchor.AnchorProvider(c,new anchor.Wallet(Keypair.generate()),{}));
const tokens={USDC:['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','BgxfHJDzm44T7XG68MYKx7YisTjZu73tVovyZSjJMpmw'],WSOL:['So11111111111111111111111111111111111111112','8PbodeaosQP19SjYFx855UMqWxH2HynZLdBXmsrbac36'],USDT:['Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB','8K9WC8xoh2rtQNY7iEGXtPvfbDCi563SdWhCAhuMP2xE']};
const result={at:new Date().toISOString(),wasabiProgram:w.programId.toBase58(),tokens:{}};
for(const [symbol,[mint,reserve]]of Object.entries(tokens)){
 const asset=new PublicKey(mint),v={mint};
 try{const a=await c.getAccountInfo(new PublicKey(reserve));const decoded=ReserveLayout.decode(a.data);v.save=Object.fromEntries(Object.entries(decoded).filter(([k])=>!['padding'].includes(k)).map(([k,x])=>[k,x?.toBase58?.()??x?.toString?.()??x]));v.save.reserve=reserve;v.save.owner=a.owner.toBase58();}catch(e){v.save={error:e.message};}
 try{const lp=PublicKey.findProgramAddressSync([Buffer.from('lp_vault'),asset.toBuffer()],w.programId)[0];const a=await w.account.lpVault.fetch(lp);v.wasabi={lp:lp.toBase58(),...Object.fromEntries(Object.entries(a).map(([k,x])=>[k,x?.toBase58?.()??x?.toString?.()??x]))};const shares=await c.getAccountInfo(a.sharesMint);v.wasabi.sharesTokenProgram=shares.owner.toBase58();}catch(e){v.wasabi={error:e.message};}
 try{const d=await getDepositContext({asset,signer:Keypair.generate().publicKey,connection:c});v.jupiter=Object.fromEntries(Object.entries(d).map(([k,x])=>[k,x?.toBase58?.()??x]));}catch(e){v.jupiter={error:e.message};}
 result.tokens[symbol]=v;console.log(symbol,JSON.stringify(v));
}
await fs.writeFile('/private/tmp/bunny-three-discovery.json',JSON.stringify(result,null,2));
