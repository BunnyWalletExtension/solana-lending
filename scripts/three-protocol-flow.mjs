import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as anchor from '@coral-xyz/anchor';
import {Connection,PublicKey,Keypair,SystemProgram,Transaction,ComputeBudgetProgram,sendAndConfirmTransaction,TransactionMessage,VersionedTransaction,AddressLookupTableProgram,SYSVAR_SLOT_HASHES_PUBKEY,SYSVAR_CLOCK_PUBKEY} from '@solana/web3.js';
import {TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,ASSOCIATED_TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync as ata,createAssociatedTokenAccountIdempotentInstruction as createAta,createTransferInstruction,getAccount,createSyncNativeInstruction} from '@solana/spl-token';
import {ReserveLayout} from '@solendprotocol/solend-sdk/state/reserve.js';
import {refreshReserveInstruction} from '@solendprotocol/solend-sdk/instructions/refreshReserve.js';
import {getDepositContext,getWithdrawContext} from '@jup-ag/lend/earn';
const rpc=process.env.SURFPOOL_RPC_URL||'http://127.0.0.1:19999';
assert(['127.0.0.1','localhost'].includes(new URL(rpc).hostname));
const c=new Connection(rpc,'confirmed'), admin=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await fs.readFile('test-payer.json'))));
const idl=JSON.parse(await fs.readFile('target/idl/solana_lending.json'));
const program=new anchor.Program(idl,new anchor.AnchorProvider(c,new anchor.Wallet(admin),{}));
const data=JSON.parse(await fs.readFile('/private/tmp/bunny-three-discovery.json'));
const pda=(...s)=>PublicKey.findProgramAddressSync(s.map(x=>typeof x==='string'?Buffer.from(x):x.toBuffer()),program.programId)[0];
const bn=n=>new anchor.BN(String(n)),config=pda('CONFIG'),usdc=new PublicKey(data.tokens.USDC.mint);
let nonce=10000;
const out=process.env.THREE_REPORT||'/private/tmp/bunny-three-results.json',results={rpc,program:program.programId.toBase58(),runAt:new Date().toISOString(),checks:[]};
async function send(ixs,signer=admin){
 const instructions=[ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),ComputeBudgetProgram.setComputeUnitPrice({microLamports:nonce++}),...ixs];
 const hashes=await c.getAccountInfo(SYSVAR_SLOT_HASHES_PUBKEY);
 const [create,address]=AddressLookupTableProgram.createLookupTable({authority:admin.publicKey,payer:admin.publicKey,recentSlot:Number(hashes.data.readBigUInt64LE(8))});
 await sendAndConfirmTransaction(c,new Transaction().add(create),[admin]);
 const unique=new Map();for(const i of instructions)for(const k of [{pubkey:i.programId,isSigner:false},...i.keys])if(!k.isSigner)unique.set(k.pubkey.toBase58(),k.pubkey);
 const keys=[...unique.values()];for(let i=0;i<keys.length;i+=20)await sendAndConfirmTransaction(c,new Transaction().add(AddressLookupTableProgram.extendLookupTable({authority:admin.publicKey,payer:admin.publicKey,lookupTable:address,addresses:keys.slice(i,i+20)})),[admin]);
 const table=(await c.getAddressLookupTable(address)).value;
 for(let i=0;i<100;i++){if(Number((await c.getAccountInfo(SYSVAR_CLOCK_PUBKEY)).data.readBigUInt64LE(0))>table.state.lastExtendedSlot)break;await new Promise(r=>setTimeout(r,100));}
 const latest=await c.getLatestBlockhash();const t=new VersionedTransaction(new TransactionMessage({payerKey:signer.publicKey,recentBlockhash:latest.blockhash,instructions}).compileToV0Message([table]));t.sign([signer]);
 const sig=await c.sendRawTransaction(t.serialize());const conf=await c.confirmTransaction({...latest,signature:sig},'confirmed');assert(!conf.value.err,JSON.stringify(conf.value.err));
 const raw=await c.getTransaction(sig,{maxSupportedTransactionVersion:0});assert(raw&&!raw.meta.err);await fs.mkdir('/private/tmp/bunny-three-txs',{recursive:true});await fs.writeFile('/private/tmp/bunny-three-txs/'+sig+'.json',JSON.stringify(raw,null,2));return sig;
}
async function check(name,fn){try{const v=await fn();results.checks.push({name,status:'PASS',...v});console.log('PASS',name,JSON.stringify(v));return v;}catch(e){const error={message:e.message,logs:e.logs||e.transactionLogs||(e.getLogs?await e.getLogs(c).catch(()=>[]):[])};results.checks.push({name,status:'FAIL',error});console.log('FAIL',name,JSON.stringify(error));}finally{await fs.writeFile(out,JSON.stringify(results,null,2));}}
async function amount(a,token=TOKEN_PROGRAM_ID){return (await getAccount(c,a,'confirmed',token)).amount;}
async function ix(method,args,known){const fields=program.idl.instructions.find(x=>x.name===method).accounts;for(const f of fields)assert(known[f.name],`Missing ${method}.${f.name}`);return program.methods[method](...args).accountsStrict(Object.fromEntries(fields.map(f=>[f.name,known[f.name]]))).instruction();}
if(!await c.getAccountInfo(config))await send([await ix('initialize',[admin.publicKey,admin.publicKey,usdc,bn(0)],{config,authority:admin.publicKey,systemProgram:SystemProgram.programId})]);
for(const suffix of ['Jupiter','Save','Wasabi'])await send([await ix('update'+suffix+'FeeConfig',[bn(500),bn(1000)],{config,feeConfig:pda(suffix==='Jupiter'?'JUPITER_LEND':suffix==='Save'?'SAVE_LEND':'WASABI_LEND','FEE_CONFIG'),authority:admin.publicKey,systemProgram:SystemProgram.programId})]);
for(const suffix of ['Jupiter','Save','Wasabi'])for(const symbol of ['USDC','USDT','WSOL']){
 if(process.env.ONLY_PROTOCOL&&suffix!==process.env.ONLY_PROTOCOL)continue;
 const market=data.tokens[symbol],proto=suffix.toLowerCase();if(market[proto].error){results.checks.push({name:`${suffix}/${symbol} market`,status:'UNAVAILABLE',reason:market[proto].error});continue;}
 const owner=Keypair.generate(),user=owner.publicKey,mint=new PublicKey(market.mint),bank=pda('BANK_SMART_WALLET',user),smart=pda('SMART_WALLET',user),position=pda('POSITION_INFO',user,mint);
 const prefix={Jupiter:'JUPITER_LEND',Save:'SAVE_LEND',Wasabi:'WASABI_LEND'}[suffix],allowed=pda(prefix,'ALLOWED_TOKEN',mint);
 const receiptMint=new PublicKey(suffix==='Jupiter'?market.jupiter.fTokenMint:suffix==='Save'?market.save.collateralMintPubkey:market.wasabi.sharesMint),receiptProgram=suffix==='Wasabi'?TOKEN_2022_PROGRAM_ID:TOKEN_PROGRAM_ID;
 const userAta=ata(mint,user),bankAta=ata(mint,bank,true),receiptAta=ata(receiptMint,bank,true,receiptProgram),feeAta=ata(mint,admin.publicKey);
 const n=symbol==='WSOL'?100000000n:100000000n,withdraw=n*4n/10n;
 const base={config,smartWallet:smart,bankSmartWallet:bank,bankSmartWalletTokenAta:bankAta,bankSmartWalletFtokenAta:receiptAta,bankSmartWalletCtokenAta:receiptAta,bankSmartWalletStokenAta:receiptAta,allowedToken:allowed,positionInfo:position,user,agent:user,ftokenMint:receiptMint,ctokenMint:receiptMint,stokenMint:receiptMint,tokenMint:mint,tokenProgram:TOKEN_PROGRAM_ID,token2022Program:TOKEN_2022_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId,feeConfig:pda(prefix,'FEE_CONFIG'),feeWallet:admin.publicKey,feeWalletTokenAta:feeAta};
 let refresh=[];
 if(suffix==='Jupiter'){const d=await getDepositContext({asset:mint,signer:user,connection:c});Object.assign(base,d,{user,agent:user,tokenMint:mint,jupiterLendingProgram:new PublicKey('jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9')});}
 if(suffix==='Save'){const r=market.save,pid=new PublicKey(r.owner);Object.assign(base,{reserveAccount:new PublicKey(r.reserve),saveVaultTokenAta:new PublicKey(r.liquiditySupplyPubkey),lendingMarketAccount:new PublicKey(r.lendingMarket),derivedLendingMarketAuthority:PublicKey.findProgramAddressSync([new PublicKey(r.lendingMarket).toBuffer()],pid)[0],saveLendingProgram:pid});refresh=[refreshReserveInstruction(base.reserveAccount,pid,new PublicKey(r.liquidityPythOracle),new PublicKey(r.liquiditySwitchboardOracle),r.extraOracle==='11111111111111111111111111111111'?undefined:new PublicKey(r.extraOracle))];}
 if(suffix==='Wasabi'){const pid=new PublicKey(data.wasabiProgram);Object.assign(base,{lpVault:new PublicKey(market.wasabi.lp),vault:new PublicKey(market.wasabi.vault),globalSettings:PublicKey.findProgramAddressSync([Buffer.from('global_settings')],pid)[0],eventAuthority:PublicKey.findProgramAddressSync([Buffer.from('__event_authority')],pid)[0],wasabiLendingProgram:pid});}
 await check(`${suffix}/${symbol} setup`,async()=>{
 await send([SystemProgram.transfer({fromPubkey:admin.publicKey,toPubkey:user,lamports:2e9})]);
 if(symbol==='WSOL')await send([createAta(user,userAta,user,mint),SystemProgram.transfer({fromPubkey:user,toPubkey:userAta,lamports:n*2n}),createSyncNativeInstruction(userAta)],owner);
 else{const r=await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'surfnet_setTokenAccount',params:[user.toBase58(),mint.toBase58(),{amount:Number(n*2n)}]})}).then(r=>r.json());assert(!r.error,JSON.stringify(r));}
 if(!await c.getAccountInfo(allowed))await send([await ix('add'+suffix+'AllowedToken',[],{config,allowedToken:allowed,authority:admin.publicKey,tokenMint:mint,systemProgram:SystemProgram.programId})]);
 await send([createAta(admin.publicKey,ata(usdc,admin.publicKey),admin.publicKey,usdc),createAta(admin.publicKey,feeAta,admin.publicKey,mint)]);
 const sig=await send([createAta(user,ata(usdc,user),user,usdc),createAta(user,bankAta,bank,mint),createAta(user,receiptAta,bank,receiptMint,receiptProgram),await ix('initSmartWallet',[],{config,smartWallet:smart,bankSmartWallet:bank,feeWallet:admin.publicKey,feeWalletTokenAta:ata(usdc,admin.publicKey),userTokenAta:ata(usdc,user),user,tokenMint:usdc,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId})],owner);return {signature:sig,owner:user.toBase58()};});
 const dep=await check(`${suffix}/${symbol} deposit`,async()=>{const before=await amount(userAta);const sig=await send([...refresh,createTransferInstruction(userAta,bankAta,user,n),await ix('depositTo'+suffix,[bn(n)],base)],owner);assert.equal(before-await amount(userAta),n);const shares=await amount(receiptAta,receiptProgram);assert(shares>0n);const p=await program.account.positionInfo.fetch(position);assert.equal(p.totalDeposited.toString(),String(n));return {signature:sig,owner:user.toBase58(),deposited:String(n),shares:String(shares)};});
 if(!dep)continue;
 await check(`${suffix}/${symbol} withdraw + redeposit remainder`,async()=>{const before=await amount(userAta),sharesBefore=await amount(receiptAta,receiptProgram);const transfer=createTransferInstruction(bankAta,userAta,bank,withdraw);const exec=await program.methods.executeInstruction(transfer.programId,transfer.keys,transfer.data).accountsStrict({smartWallet:smart,user}).remainingAccounts([...transfer.keys.map(k=>({...k,isSigner:k.pubkey.equals(bank)?false:k.isSigner})),{pubkey:transfer.programId,isSigner:false,isWritable:false}]).instruction();const sig=await send([...refresh,await ix('withdrawFrom'+suffix,[bn(withdraw)],base),exec],owner);assert.equal(await amount(userAta)-before,withdraw);const sharesAfter=await amount(receiptAta,receiptProgram);assert(sharesAfter>0n&&sharesAfter<sharesBefore);assert.equal(await amount(bankAta),0n);return {signature:sig,withdrawn:String(withdraw),sharesBefore:String(sharesBefore),sharesAfter:String(sharesAfter),walletDelta:String(await amount(userAta)-before)};});
}
await fs.writeFile(out,JSON.stringify(results,null,2));console.log('REPORT',out);
