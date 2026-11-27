// Local wallet API adapters. Markets are resolved from forked on-chain accounts.
import {assetHolding} from './asset-holdings.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import * as anchor from '@coral-xyz/anchor';
import {Connection,PublicKey,SystemProgram} from '@solana/web3.js';
import {TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,ASSOCIATED_TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync as ata,createAssociatedTokenAccountIdempotentInstruction as createAta,createTransferInstruction,getAccount,getMint} from '@solana/spl-token';
import {ReserveLayout} from '@solendprotocol/solend-sdk/state/reserve.js';
import {refreshReserveInstruction} from '@solendprotocol/solend-sdk/instructions/refreshReserve.js';
import {getDepositContext} from '@jup-ag/lend/earn';
export const EARN_TOKENS={USDC:{mint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',decimals:6,reserve:'BgxfHJDzm44T7XG68MYKx7YisTjZu73tVovyZSjJMpmw'},USDT:{mint:'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',decimals:6,reserve:'8K9WC8xoh2rtQNY7iEGXtPvfbDCi563SdWhCAhuMP2xE'},WSOL:{mint:'So11111111111111111111111111111111111111112',decimals:9,reserve:'8PbodeaosQP19SjYFx855UMqWxH2HynZLdBXmsrbac36'}};
export const EARN_PROTOCOLS={jupiter:{suffix:'Jupiter',prefix:'JUPITER_LEND',id:'jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9'},save:{suffix:'Save',prefix:'SAVE_LEND',id:'So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo'},wasabi:{suffix:'Wasabi',prefix:'WASABI_LEND',id:'spicyTHtbmarmUxwFSHYpA8G4uP2nRNq38RReMpoZ9c'}};
export async function createEarnAdapters({connection:c,program,provider,admin,root,adminSend}){
 const widl=JSON.parse(await fs.readFile(path.join(root,'sdk/protocol/wasabi/wasabi.json'))),w=new anchor.Program(widl,provider);
 const jidl=JSON.parse(await fs.readFile(path.join(root,'sdk/protocol/jupiter/jupiter-lend.json'))),j=new anchor.Program(jidl,provider);
 const pda=(...s)=>PublicKey.findProgramAddressSync(s.map(x=>typeof x==='string'?Buffer.from(x):x.toBuffer()),program.programId)[0],config=pda('CONFIG'),bn=n=>new anchor.BN(String(n));
 async function tokens(a,p=TOKEN_PROGRAM_ID){try{return (await getAccount(c,a,'confirmed',p)).amount;}catch(e){if(e.name==='TokenAccountNotFoundError')return 0n;throw e;}}
 async function resolve(owner,symbol,protocol){
  const t=EARN_TOKENS[symbol],p=EARN_PROTOCOLS[protocol];if(!t||!p)throw Error('Unsupported asset or protocol');
  const mint=new PublicKey(t.mint),pid=new PublicKey(p.id),bank=pda('BANK_SMART_WALLET',owner),smart=pda('SMART_WALLET',owner),position=pda('POSITION_INFO',owner,mint);
  const known={config,smartWallet:smart,bankSmartWallet:bank,bankSmartWalletTokenAta:ata(mint,bank,true),allowedToken:pda(p.prefix,'ALLOWED_TOKEN',mint),positionInfo:position,user:owner,agent:owner,tokenMint:mint,tokenProgram:TOKEN_PROGRAM_ID,token2022Program:TOKEN_2022_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId,feeConfig:pda(p.prefix,'FEE_CONFIG'),feeWallet:admin.publicKey,feeWalletTokenAta:ata(mint,admin.publicKey)};
  let receipt,receiptProgram=TOKEN_PROGRAM_ID,refresh=[],reserve,lp;
  if(protocol==='jupiter'){const d=await getDepositContext({asset:mint,signer:owner,connection:c});Object.assign(known,d,{user:owner,agent:owner,tokenMint:mint,jupiterLendingProgram:pid});receipt=d.fTokenMint;}
  if(protocol==='save'){
   const address=new PublicKey(t.reserve),a=await c.getAccountInfo(address);if(!a||!a.owner.equals(pid))throw Error('Save reserve is unavailable');reserve=ReserveLayout.decode(a.data);if(!reserve.liquidityMintPubkey.equals(mint))throw Error('Save reserve mint mismatch');receipt=reserve.collateralMintPubkey;
   Object.assign(known,{reserveAccount:address,saveVaultTokenAta:reserve.liquiditySupplyPubkey,lendingMarketAccount:reserve.lendingMarket,derivedLendingMarketAuthority:PublicKey.findProgramAddressSync([reserve.lendingMarket.toBuffer()],pid)[0],saveLendingProgram:pid});
   refresh=[refreshReserveInstruction(address,pid,reserve.liquidityPythOracle,reserve.liquiditySwitchboardOracle,reserve.extraOracle.equals(SystemProgram.programId)?undefined:reserve.extraOracle)];
  }
  if(protocol==='wasabi'){
   const address=PublicKey.findProgramAddressSync([Buffer.from('lp_vault'),mint.toBuffer()],pid)[0];lp=await w.account.lpVault.fetchNullable(address);if(!lp)throw Error(`Wasabi has no ${symbol} vault`);if(!lp.asset.equals(mint))throw Error('Wasabi vault mint mismatch');receipt=lp.sharesMint;receiptProgram=TOKEN_2022_PROGRAM_ID;
   Object.assign(known,{lpVault:address,vault:lp.vault,globalSettings:PublicKey.findProgramAddressSync([Buffer.from('global_settings')],pid)[0],eventAuthority:PublicKey.findProgramAddressSync([Buffer.from('__event_authority')],pid)[0],wasabiLendingProgram:pid});
  }
  const receiptAta=ata(receipt,bank,true,receiptProgram);Object.assign(known,{ftokenMint:receipt,ctokenMint:receipt,stokenMint:receipt,bankSmartWalletFtokenAta:receiptAta,bankSmartWalletCtokenAta:receiptAta,bankSmartWalletStokenAta:receiptAta});
  return {t,p,mint,bank,smart,position,known,receipt,receiptAta,receiptProgram,refresh,reserve,lp,userAta:ata(mint,owner)};
 }
 async function instruction(name,n,known,limits=null){const fields=program.idl.instructions.find(x=>x.name===name).accounts;return program.methods[name](bn(n),...(limits?[limits]:[])).accountsStrict(Object.fromEntries(fields.map(f=>[f.name,known[f.name]]))).instruction();}
 async function ensure(m){
  const k=m.known;
  if(!await c.getAccountInfo(k.feeConfig))await adminSend(await program.methods['update'+m.p.suffix+'FeeConfig'](bn(500),bn(1000)).accountsStrict({config,feeConfig:k.feeConfig,authority:admin.publicKey,systemProgram:SystemProgram.programId}).instruction());
  if(!await c.getAccountInfo(k.allowedToken))await adminSend(await program.methods['add'+m.p.suffix+'AllowedToken']().accountsStrict({config,allowedToken:k.allowedToken,authority:admin.publicKey,tokenMint:m.mint,systemProgram:SystemProgram.programId}).instruction());
  await adminSend(createAta(admin.publicKey,k.feeWalletTokenAta,admin.publicKey,m.mint));
 }
 async function syncSaveOracles(m){
  // Surfpool 0.10.x caches forked oracles forever. Clone fresh account bytes,
  // never edit a price, publish timestamp, reserve or program validation.
  const remote=new Connection(process.env.SURFPOOL_ORACLE_RPC||'https://api.mainnet-beta.solana.com','confirmed');
  const addresses=[m.reserve.liquidityPythOracle,m.reserve.liquiditySwitchboardOracle,m.reserve.extraOracle].filter(a=>!a.equals(SystemProgram.programId)&&!a.toBase58().startsWith('nu111'));
  const upstream=await remote.getMultipleAccountsInfoAndContext(addresses);
  for(let i=0;i<addresses.length;i++){
   const a=upstream.value[i];if(!a)throw Error('Upstream oracle is unavailable');
   const response=await fetch(c.rpcEndpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'surfnet_setAccount',params:[addresses[i].toBase58(),{lamports:a.lamports,owner:a.owner.toBase58(),executable:a.executable,data:a.data.toString('hex')}]})}).then(r=>r.json());
   if(response.error)throw Error('Unable to sync fork oracle: '+JSON.stringify(response.error));
   const copied=await c.getAccountInfo(addresses[i]);if(!copied.data.equals(a.data))throw Error('Oracle copy verification failed');
   const record={at:new Date().toISOString(),rpc:c.rpcEndpoint,upstream:remote.rpcEndpoint,upstreamSlot:upstream.context.slot,address:addresses[i].toBase58(),sha256:createHash('sha256').update(a.data).digest('hex')};
   await fs.appendFile(path.join(root,'oracle-sync.jsonl'),JSON.stringify(record)+'\n');
  }
 }
 async function build(owner,symbol,protocol,action,n,limits=null){
  const m=await resolve(owner,symbol,protocol),k=m.known;await ensure(m);if(protocol==='save')await syncSaveOracles(m);
  const position=await program.account.positionInfo.fetchNullable(m.position);
  if(position&&!position.protocol.equals(SystemProgram.programId)&&!position.protocol.equals(new PublicKey(m.p.id)))throw Error('Withdraw the existing position in this token before changing protocols');
  const setup=[createAta(owner,m.userAta,owner,m.mint),createAta(owner,k.bankSmartWalletTokenAta,m.bank,m.mint),createAta(owner,m.receiptAta,m.bank,m.receipt,m.receiptProgram)];
  if(action==='deposit')return [...setup,...m.refresh,createTransferInstruction(m.userAta,k.bankSmartWalletTokenAta,owner,n),await instruction('depositTo'+m.p.suffix,n,k)];
  const transfer=createTransferInstruction(k.bankSmartWalletTokenAta,m.userAta,m.bank,n);
  const exec=await program.methods.executeInstruction(transfer.programId,transfer.keys,transfer.data).accountsStrict({smartWallet:m.smart,user:owner}).remainingAccounts([...transfer.keys.map(x=>({...x,isSigner:x.pubkey.equals(m.bank)?false:x.isSigner})),{pubkey:transfer.programId,isSigner:false,isWritable:false}]).instruction();
  return [...setup,...m.refresh,await instruction('withdrawFrom'+m.p.suffix+(limits?'WithLimits':''),n,k,limits?Object.fromEntries(Object.entries(limits).map(([key,value])=>[key,bn(value)])):null),exec];
 }
 async function snapshot(owner){
  const balances={},bankBalances={},holdings={},positions={},markets={};
  await Promise.all(Object.entries(EARN_TOKENS).map(async([symbol,t])=>{
   const mint=new PublicKey(t.mint),bank=pda('BANK_SMART_WALLET',owner);const [available,idle]=await Promise.all([tokens(ata(mint,owner)),tokens(ata(mint,bank,true))]);balances[symbol]=Number(available)/10**t.decimals;bankBalances[symbol]=Number(idle)/10**t.decimals;
   const position=await program.account.positionInfo.fetchNullable(pda('POSITION_INFO',owner,mint));
   const protocol=position?Object.keys(EARN_PROTOCOLS).find(p=>position.protocol.toBase58()===EARN_PROTOCOLS[p].id):null;
   await Promise.all(Object.keys(EARN_PROTOCOLS).map(async id=>{
    try{const m=await resolve(owner,symbol,id);const allowed=await program.account.allowedToken.fetchNullable(m.known.allowedToken);markets[`${id}:${symbol}`]={available:!allowed?.isLocked,reason:allowed?.isLocked?'Deposits paused':null};}
    catch(e){markets[`${id}:${symbol}`]={available:false,reason:e.message};}
   }));
   if(!protocol){positions[symbol]={protocol:null,assets:0,principal:0,feesPaid:0,shares:'0'};holdings[symbol]=assetHolding(available,idle,0n,0n,t.decimals);return;}
   const m=await resolve(owner,symbol,protocol),shares=await tokens(m.receiptAta,m.receiptProgram);let assets=0n;
   if(protocol==='jupiter'){const lending=await j.account.lending.fetch(m.known.lending);assets=shares*BigInt(lending.tokenExchangePrice.toString())/1000000000000n;}
   if(protocol==='save'){const r=m.reserve,total=BigInt(r.liquidityAvailableAmount.toString())*10n**18n+BigInt(r.liquidityBorrowedAmountWads.toString())-BigInt(r.accumulatedProtocolFeesWads.toString());const supply=BigInt(r.collateralMintTotalSupply.toString());assets=supply?shares*total/supply/10n**18n:shares;}
   if(protocol==='wasabi'){const supply=(await getMint(c,m.receipt,'confirmed',m.receiptProgram)).supply;assets=supply?shares*BigInt(m.lp.totalAssets.toString())/supply:0n;}
   holdings[symbol]=assetHolding(available,idle,assets,BigInt(position.totalDeposited.toString()),t.decimals);
   positions[symbol]={protocol,assets:Number(assets)/10**t.decimals,principal:Number(position.totalDeposited.toString())/10**t.decimals,feesPaid:Number(position.performanceFeePaid.toString())/10**t.decimals,shares:String(shares)};
  }));
  return {balances,bankBalances,holdings,positions,markets};
 }
 return {build,snapshot,resolve};
}
