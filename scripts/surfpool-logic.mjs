import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import * as anchor from '@coral-xyz/anchor';
import {
  Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, ComputeBudgetProgram,
} from '@solana/web3.js';
import {
  createMint, mintTo, getAccount, getOrCreateAssociatedTokenAccount,
  createTransferInstruction, createRevokeInstruction, TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { getDepositContext, getWithdrawContext } from '@jup-ag/lend/earn';

const rpc = process.env.SURFPOOL_RPC_URL || 'http://127.0.0.1:18999';
assert(['127.0.0.1','localhost','::1'].includes(new URL(rpc).hostname), 'This suite only submits transactions to a local Surfpool RPC');
const root = process.cwd();
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await fs.readFile(process.env.ANCHOR_WALLET || path.join(root,'test-payer.json'),'utf8'))));
const idl = JSON.parse(await fs.readFile(process.env.IDL_PATH || path.join(root,'target/idl/solana_lending.json'),'utf8'));
const connection = new Connection(rpc,'confirmed');
const provider = new anchor.AnchorProvider(connection,new anchor.Wallet(payer),{commitment:'confirmed',preflightCommitment:'confirmed'});
const program = new anchor.Program(idl,provider);
const bn = n => new anchor.BN(String(n));
const pda = (...seeds) => PublicKey.findProgramAddressSync(seeds.map(s => typeof s==='string'?Buffer.from(s):s.toBuffer()),program.programId)[0];
const owner=Keypair.generate(), bot=Keypair.generate(), attacker=Keypair.generate(), poor=Keypair.generate(), fee=Keypair.generate();
const results=[];
function errorInfo(e) {
  return {message:String(e?.message||e), code:e?.error?.errorCode?.number ?? null, logs:e?.logs || e?.transactionLogs || []};
}
async function check(name,fn,{policy=false}={}) {
  const start=Date.now();
  try {
    const details=await fn();
    results.push({name,status:'PASS',policy,milliseconds:Date.now()-start,details:details??null});
    console.log(`PASS ${name}`);
  } catch(e) {
    results.push({name,status:'FAIL',policy,milliseconds:Date.now()-start,error:errorInfo(e)});
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
async function rejects(fn,codes) {
  try { await fn(); } catch(e) {
    if(codes) assert(codes.includes(e?.error?.errorCode?.number),`Expected error ${codes.join('/')} but got ${JSON.stringify(errorInfo(e))}`);
    return errorInfo(e);
  }
  assert.fail('Transaction unexpectedly succeeded');
}
let nonce=1;
async function send(builder,signers=[]) {
  // Identical instructions can share the same recent blockhash on fast local chains.
  // Make each submission unique so duplicate-transaction detection cannot mask a state check.
  return builder.preInstructions([ComputeBudgetProgram.setComputeUnitLimit({units:1_000_000}),ComputeBudgetProgram.setComputeUnitPrice({microLamports:nonce++})]).signers(signers).rpc();
}
async function ata(mint,authority,offCurve=false) {
  return (await getOrCreateAssociatedTokenAccount(connection,payer,mint,authority,offCurve,'confirmed')).address;
}
async function tokens(address) {return (await getAccount(connection,address,'confirmed')).amount;}
async function transfer(ix,signer=payer) {return sendAndConfirmTransaction(connection,new Transaction().add(ix),[signer],{commitment:'confirmed'});}
const config=pda('CONFIG');
const smart=pda('SMART_WALLET',owner.publicKey);
const bank=pda('BANK_SMART_WALLET',owner.publicKey);
const feeConfig = prefix => pda(prefix,'FEE_CONFIG');
const allowed = prefix => pda(prefix,'ALLOWED_TOKEN',mint);
let mint,receiptMint,userAta,feeAta,bankAta,bankReceiptAta;

try {
  // This suite owns an isolated local Program ID. Clear its singleton config for reruns.
  const reset = await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'surfnet_setAccount',params:[config.toBase58(),{lamports:0,owner:SystemProgram.programId.toBase58(),data:''}]})}).then(r=>r.json());
  assert(!reset.error,JSON.stringify(reset.error));
  for (const actor of [owner,bot,attacker,poor,fee]) {
    await transfer(SystemProgram.transfer({fromPubkey:payer.publicKey,toPubkey:actor.publicKey,lamports:2_000_000_000}));
  }
  mint=await createMint(connection,payer,payer.publicKey,null,6);
  receiptMint=await createMint(connection,payer,payer.publicKey,null,6);
  userAta=await ata(mint,owner.publicKey);
  feeAta=await ata(mint,fee.publicKey);
  bankAta=await ata(mint,bank,true);
  bankReceiptAta=await ata(receiptMint,bank,true);
  await mintTo(connection,payer,mint,userAta,payer,1_000_000_000n);

  await check('initialize config and persist authority/fee values',async()=>{
    const signature=await send(program.methods.initialize(bot.publicKey,fee.publicKey,mint,bn(1_000_000)).accountsStrict({config,authority:payer.publicKey,systemProgram:SystemProgram.programId}));
    const c=await program.account.config.fetch(config);
    assert(c.authority.equals(payer.publicKey));assert(c.botServer.equals(bot.publicKey));assert.equal(c.feeAmount.toString(),'1000000');
    return {signature};
  });
  await check('reject duplicate config initialization',()=>rejects(()=>send(program.methods.initialize(bot.publicKey,fee.publicKey,mint,bn(0)).accountsStrict({config,authority:payer.publicKey,systemProgram:SystemProgram.programId}))));
  const configure=(authority,fields)=>program.methods.configure({botServer:null,feeWallet:null,feeTokenMint:null,feeAmount:null,...fields}).accountsStrict({config,authority});
  await check('reject unauthorized configure',()=>rejects(()=>send(configure(attacker.publicKey,{feeAmount:bn(0)}),[attacker]),[2003]));
  await check('authorized partial configure preserves other fields',async()=>{
    await send(configure(payer.publicKey,{feeAmount:bn(2_000_000)}));
    let c=await program.account.config.fetch(config);assert.equal(c.feeAmount.toString(),'2000000');assert(c.botServer.equals(bot.publicKey));
    await send(configure(payer.publicKey,{feeAmount:bn(1_000_000)}));
  });

  for (const [prefix,method,accountName] of [
    ['JUPITER_LEND','updateJupiterFeeConfig','jupiterFeeConfig'],
    ['SAVE_LEND','updateSaveFeeConfig','saveFeeConfig'],
    ['WASABI_LEND','updateWasabiFeeConfig','wasabiFeeConfig'],
  ]) {
    const update=(authority,a,b)=>program.methods[method](bn(a),bn(b)).accountsStrict({config,feeConfig:feeConfig(prefix),authority,systemProgram:SystemProgram.programId});
    await check(`${prefix}: authorized fee configuration`,async()=>{
      await send(update(payer.publicKey,500,1000));
      const f=await program.account[accountName].fetch(feeConfig(prefix));
      assert.equal(f.simpleEarnPerformanceFeePercent.toString(),'500');assert.equal(f.proEarnPerformanceFeePercent.toString(),'1000');
    });
    await check(`${prefix}: reject unauthorized fee configuration`,()=>rejects(()=>send(update(attacker.publicKey,0,0),[attacker]),[2003]));
    await check(`${prefix}: accept exact zero/100 percent fee boundaries`,async()=>{
      await send(update(payer.publicKey,0,10000));
      const f=await program.account[accountName].fetch(feeConfig(prefix));
      assert.equal(f.simpleEarnPerformanceFeePercent.toString(),'0');
      assert.equal(f.proEarnPerformanceFeePercent.toString(),'10000');
      await send(update(payer.publicKey,500,1000));
    });
    await check(`${prefix}: reject fee above 100 percent`,async()=>{
      try {await rejects(()=>send(update(payer.publicKey,10001,10001)));}
      finally {await send(update(payer.publicKey,500,1000));}
    },{policy:true});
  }

  const initWallet=(user,userTokenAta,smartWallet,bankSmartWallet)=>program.methods.initSmartWallet().accountsStrict({config,smartWallet,bankSmartWallet,feeWallet:fee.publicKey,feeWalletTokenAta:feeAta,userTokenAta,user,tokenMint:mint,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId});
  await check('create smart wallet and charge exact creation fee',async()=>{
    const beforeUser=await tokens(userAta),beforeFee=await tokens(feeAta);
    const signature=await send(initWallet(owner.publicKey,userAta,smart,bank),[owner]);
    const w=await program.account.smartWallet.fetch(smart);
    assert(w.authority.equals(owner.publicKey));assert(w.agent.equals(owner.publicKey));assert.equal(w.pendingSwitchAgent,false);
    assert.equal(beforeUser-await tokens(userAta),1_000_000n);assert.equal(await tokens(feeAta)-beforeFee,1_000_000n);
    return {signature};
  });
  await check('reject duplicate smart wallet creation',()=>rejects(()=>send(initWallet(owner.publicKey,userAta,smart,bank),[owner])));
  await check('insufficient creation fee rolls back wallet creation',async()=>{
    const poorAta=await ata(mint,poor.publicKey),poorSmart=pda('SMART_WALLET',poor.publicKey),poorBank=pda('BANK_SMART_WALLET',poor.publicKey);
    await rejects(()=>send(initWallet(poor.publicKey,poorAta,poorSmart,poorBank),[poor]));
    assert.equal(await connection.getAccountInfo(poorSmart),null);
  });
  const depositWallet=(user,smartWallet)=>program.methods.depositToSmartWallet().accountsStrict({smartWallet,bankSmartWallet:bank,bankSmartWalletTokenAta:bankAta,userTokenAta:userAta,user,tokenMint:mint,tokenProgram:TOKEN_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId});
  await check('deposit transfers full user token balance into bank PDA ATA',async()=>{
    const amount=await tokens(userAta);await send(depositWallet(owner.publicKey,smart),[owner]);
    assert.equal(await tokens(userAta),0n);assert.equal(await tokens(bankAta),amount);
    return {amount:String(amount),semantics:'sweep entire ATA balance; no amount parameter in current ABI'};
  });
  await check('reject deposit using another owners smart wallet',()=>rejects(()=>send(depositWallet(attacker.publicKey,smart),[attacker]),[2006]));
  async function execute(ix,signer=owner) {
    const metas=ix.keys.map(k=>({pubkey:k.pubkey,isSigner:k.isSigner,isWritable:k.isWritable}));
    const remaining=ix.keys.map(k=>({...k,isSigner:k.pubkey.equals(bank)?false:k.isSigner}));
    remaining.push({pubkey:ix.programId,isSigner:false,isWritable:false});
    return send(program.methods.executeInstruction(ix.programId,metas,ix.data).accountsStrict({smartWallet:smart,user:signer.publicKey}).remainingAccounts(remaining),[signer]);
  }
  await check('owner executes token withdrawal using PDA signer',async()=>{
    const amount=25_000n,before=await tokens(userAta);
    await execute(createTransferInstruction(bankAta,userAta,bank,amount));
    assert.equal(await tokens(userAta)-before,amount);
  });
  await check('reject generic execution signed by a different owner',()=>rejects(()=>execute(createTransferInstruction(bankAta,userAta,bank,1n),attacker),[2006]));
  await check('preserve readonly signer metas during CPI',()=>execute(createRevokeInstruction(bankAta,bank)),{policy:true});

  const request=()=>program.methods.requestSwitchAgent().accountsStrict({config,smartWallet:smart,user:owner.publicKey,systemProgram:SystemProgram.programId});
  const switchAgent=signer=>program.methods.switchAgent().accountsStrict({config,smartWallet:smart,user:owner.publicKey,bot:signer.publicKey,systemProgram:SystemProgram.programId});
  await check('reject switch without pending owner request',()=>rejects(()=>send(switchAgent(bot),[bot]),[6002]));
  await check('owner requests agent change without changing current agent',async()=>{
    await send(request(),[owner]);const w=await program.account.smartWallet.fetch(smart);
    assert.equal(w.pendingSwitchAgent,true);assert(w.agent.equals(owner.publicKey));
  });
  await check('reject duplicate pending switch request',()=>rejects(()=>send(request(),[owner]),[6002]));
  await check('reject switch confirmation from unauthorized bot',()=>rejects(()=>send(switchAgent(attacker),[attacker]),[6000]));
  await check('configured bot confirms delegation and clears pending flag',async()=>{
    await send(switchAgent(bot),[bot]);const w=await program.account.smartWallet.fetch(smart);
    assert(w.agent.equals(bot.publicKey));assert.equal(w.pendingSwitchAgent,false);
  });
  await check('owner can still recover tokens through generic execution in bot mode',()=>execute(createTransferInstruction(bankAta,userAta,bank,1n)));
  await check('owner request plus bot confirmation returns agent to owner',async()=>{
    await send(request(),[owner]);await send(switchAgent(bot),[bot]);const w=await program.account.smartWallet.fetch(smart);
    assert(w.agent.equals(owner.publicKey));assert.equal(w.pendingSwitchAgent,false);
  });

  await check('admin adds allowed Jupiter token',async()=>{
    await send(program.methods.addJupiterAllowedToken().accountsStrict({config,allowedToken:allowed('JUPITER_LEND'),authority:payer.publicKey,tokenMint:mint,systemProgram:SystemProgram.programId}));
    const a=await program.account.allowedToken.fetch(allowed('JUPITER_LEND'));assert(a.tokenMint.equals(mint));assert.equal(a.isLocked,false);
  });
  const dummy=fee.publicKey;
  function jupiterDeposit(signer) {
    return program.methods.depositToJupiter(bn(1)).accountsStrict({
      config,smartWallet:smart,bankSmartWallet:bank,bankSmartWalletTokenAta:bankAta,bankSmartWalletFtokenAta:bankReceiptAta,
      allowedToken:allowed('JUPITER_LEND'),positionInfo:pda('POSITION_INFO',owner.publicKey,mint),
      lendingAdmin:dummy,lending:dummy,supplyTokenReservesLiquidity:dummy,lendingSupplyPositionOnLiquidity:dummy,rateModel:dummy,
      vault:dummy,liquidity:dummy,liquidityProgram:dummy,rewardsRateModel:dummy,
      jupiterLendingProgram:SystemProgram.programId,user:owner.publicKey,agent:signer.publicKey,ftokenMint:receiptMint,tokenMint:mint,
      tokenProgram:TOKEN_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId,
    });
  }
  await check('owner Jupiter deposit rejects wrong downstream program',()=>rejects(()=>send(jupiterDeposit(owner),[owner]),[6007]));
  await check('stranger Jupiter deposit rejected by authorization',()=>rejects(()=>send(jupiterDeposit(attacker),[attacker]),[6001]));
  await check('inactive bot must fail authorization before downstream validation',()=>rejects(()=>send(jupiterDeposit(bot),[bot]),[6001]),{policy:true});
  await check('failed Jupiter CPI validation rolls back position account',async()=>assert.equal(await connection.getAccountInfo(pda('POSITION_INFO',owner.publicKey,mint)),null));
  const lock=isLock=>program.methods.lockJupiterAllowedToken(isLock).accountsStrict({config,allowedToken:allowed('JUPITER_LEND'),authority:payer.publicKey,tokenMint:mint,tokenProgram:TOKEN_PROGRAM_ID});
  await check('locked token deposit is rejected',async()=>{
    await send(lock(true));await rejects(()=>send(jupiterDeposit(owner),[owner]),[6003]);await send(lock(false));
  });

  // A synthetic PositionInfo allows reaching withdrawal authorization without
  // pretending a synthetic mint is a real downstream lending market.
  const position=pda('POSITION_INFO',owner.publicKey,mint);
  const positionData=Buffer.concat([createHash('sha256').update('account:PositionInfo').digest().subarray(0,8),Buffer.alloc(48)]);
  const fixture=await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:2,method:'surfnet_setAccount',params:[position.toBase58(),{lamports:2_000_000,owner:program.programId.toBase58(),data:positionData.toString('hex')}]})}).then(r=>r.json());
  assert(!fixture.error,JSON.stringify(fixture.error));
  const wasabiReceiptMint=await createMint(connection,payer,payer.publicKey,null,6,undefined,undefined,TOKEN_2022_PROGRAM_ID);
  const wasabiReceiptAta=(await getOrCreateAssociatedTokenAccount(connection,payer,wasabiReceiptMint,bank,true,'confirmed',undefined,TOKEN_2022_PROGRAM_ID)).address;
  for (const [prefix,suffix] of [['JUPITER_LEND','Jupiter'],['SAVE_LEND','Save'],['WASABI_LEND','Wasabi']]) {
    if(suffix!=='Jupiter') await send(program.methods[`add${suffix}AllowedToken`]().accountsStrict({config,allowedToken:allowed(prefix),authority:payer.publicKey,tokenMint:mint,systemProgram:SystemProgram.programId}));
    function lendingBuilder(operation,signer) {
      const name=operation==='depositTo'?`depositTo${suffix}`:`withdrawFrom${suffix}`;
      const known={config,smartWallet:smart,bankSmartWallet:bank,bankSmartWalletTokenAta:bankAta,
        bankSmartWalletFtokenAta:bankReceiptAta,bankSmartWalletCtokenAta:bankReceiptAta,bankSmartWalletStokenAta:wasabiReceiptAta,
        feeConfig:feeConfig(prefix),feeWallet:fee.publicKey,feeWalletTokenAta:feeAta,allowedToken:allowed(prefix),positionInfo:position,
        user:owner.publicKey,agent:signer.publicKey,ftokenMint:receiptMint,ctokenMint:receiptMint,stokenMint:wasabiReceiptMint,tokenMint:mint,
        tokenProgram:TOKEN_PROGRAM_ID,token2022Program:TOKEN_2022_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId,
        jupiterLendingProgram:SystemProgram.programId,saveLendingProgram:SystemProgram.programId,wasabiLendingProgram:SystemProgram.programId};
      const accounts=Object.fromEntries(program.idl.instructions.find(i=>i.name===name).accounts.map(a=>[a.name,known[a.name]||dummy]));
      return program.methods[name](bn(1)).accountsStrict(accounts);
    }
    await check(`${suffix}: inactive bot rejected before withdrawal CPI`,()=>rejects(()=>send(lendingBuilder('withdraw',bot),[bot]),[6001]),{policy:true});
    if(suffix!=='Jupiter') await check(`${suffix}: inactive bot rejected before deposit CPI`,()=>rejects(()=>send(lendingBuilder('depositTo',bot),[bot]),[6001]),{policy:true});
  }

  if(process.env.TEST_MAINNET_JUPITER==='1') {
    const mainOwner=Keypair.generate(),usdc=new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
    const mainSmart=pda('SMART_WALLET',mainOwner.publicKey),mainBank=pda('BANK_SMART_WALLET',mainOwner.publicKey);
    let d,mainTokenAta,mainReceiptAta,mainFeeAta,mainUserAta,mainDepositAccounts,mainWithdrawAccounts;
    await check('mainnet fork: prepare real Jupiter USDC market with synthetic owner funds',async()=>{
      await transfer(SystemProgram.transfer({fromPubkey:payer.publicKey,toPubkey:mainOwner.publicKey,lamports:2_000_000_000}));
      d=await getDepositContext({asset:usdc,signer:mainOwner.publicKey,connection});
      const funded=await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:3,method:'surfnet_setTokenAccount',params:[mainOwner.publicKey.toBase58(),usdc.toBase58(),{amount:200_000_000}]})}).then(r=>r.json());
      assert(!funded.error,JSON.stringify(funded.error));
      mainUserAta=getAssociatedTokenAddressSync(usdc,mainOwner.publicKey);
      mainFeeAta=await ata(usdc,fee.publicKey);mainTokenAta=await ata(usdc,mainBank,true);mainReceiptAta=await ata(d.fTokenMint,mainBank,true);
      await send(configure(payer.publicKey,{feeTokenMint:usdc}));
      const usdcAllowed=pda('JUPITER_LEND','ALLOWED_TOKEN',usdc);
      if(!await connection.getAccountInfo(usdcAllowed)) {
        await send(program.methods.addJupiterAllowedToken().accountsStrict({config,allowedToken:usdcAllowed,authority:payer.publicKey,tokenMint:usdc,systemProgram:SystemProgram.programId}));
      }
      await send(program.methods.initSmartWallet().accountsStrict({config,smartWallet:mainSmart,bankSmartWallet:mainBank,feeWallet:fee.publicKey,feeWalletTokenAta:mainFeeAta,userTokenAta:mainUserAta,user:mainOwner.publicKey,tokenMint:usdc,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId}),[mainOwner]);
      await send(program.methods.depositToSmartWallet().accountsStrict({smartWallet:mainSmart,bankSmartWallet:mainBank,bankSmartWalletTokenAta:mainTokenAta,userTokenAta:mainUserAta,user:mainOwner.publicKey,tokenMint:usdc,tokenProgram:TOKEN_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId}),[mainOwner]);
      return {market:d.lending.toBase58(),receiptMint:d.fTokenMint.toBase58(),funding:'Surfpool-only token balance cheatcode; downstream market/program forked from mainnet'};
    });
    let deposited=false;
    await check('mainnet fork: deposit 100 USDC through actual Jupiter CPI',async()=>{
      assert(d && mainReceiptAta,'Market preparation failed');
      const accounts={config,smartWallet:mainSmart,bankSmartWallet:mainBank,bankSmartWalletTokenAta:mainTokenAta,bankSmartWalletFtokenAta:mainReceiptAta,
        allowedToken:pda('JUPITER_LEND','ALLOWED_TOKEN',usdc),positionInfo:pda('POSITION_INFO',mainOwner.publicKey,usdc),
        lendingAdmin:d.lendingAdmin,lending:d.lending,supplyTokenReservesLiquidity:d.supplyTokenReservesLiquidity,lendingSupplyPositionOnLiquidity:d.lendingSupplyPositionOnLiquidity,
        rateModel:d.rateModel,vault:d.vault,liquidity:d.liquidity,liquidityProgram:d.liquidityProgram,rewardsRateModel:d.rewardsRateModel,
        jupiterLendingProgram:new PublicKey('jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9'),user:mainOwner.publicKey,agent:mainOwner.publicKey,ftokenMint:d.fTokenMint,
        tokenMint:usdc,tokenProgram:TOKEN_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId};
      mainDepositAccounts=accounts;
      const before=await tokens(mainTokenAta);
      const signature=await send(program.methods.depositToJupiter(bn(100_000_000)).accountsStrict(accounts),[mainOwner]);
      assert.equal(before-await tokens(mainTokenAta),100_000_000n);assert(await tokens(mainReceiptAta)>0n);deposited=true;
      return {signature,receiptBalance:String(await tokens(mainReceiptAta))};
    });
    let feeBefore=0n,paidBefore=0n;
    await check('Surfpool fixture: seed accounting cost basis to exercise a nonzero fee',async()=>{
      assert(deposited,'Requires a real forked Jupiter deposit');
      const positionAddress=pda('POSITION_INFO',mainOwner.publicKey,usdc);
      const account=await connection.getAccountInfo(positionAddress);
      const data=Buffer.from(account.data);
      // account discriminator (8) + protocol pubkey (32), then total_deposited u64.
      // This is an explicit accounting fixture, not a claim of market-generated yield.
      data.writeBigUInt64LE(90_000_000n,40);
      const response=await fetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:4,method:'surfnet_setAccount',params:[positionAddress.toBase58(),{data:data.toString('hex')}]})}).then(r=>r.json());
      assert(!response.error,JSON.stringify(response.error));
      feeBefore=await tokens(mainFeeAta);
      paidBefore=(await program.account.positionInfo.fetch(positionAddress)).performanceFeePaid;
      return {fixturePrincipal:'90000000',actualDeposit:'100000000',purpose:'exercise fee accounting under explicit local state injection'};
    });
    await check('mainnet fork: withdraw 50 USDC through actual Jupiter CPI',async()=>{
      assert(deposited,'Deposit must succeed before withdrawal can be verified');
      const w=await getWithdrawContext({asset:usdc,signer:mainOwner.publicKey,connection});
      const known={config,smartWallet:mainSmart,bankSmartWallet:mainBank,bankSmartWalletTokenAta:mainTokenAta,bankSmartWalletFtokenAta:mainReceiptAta,
        feeConfig:feeConfig('JUPITER_LEND'),feeWallet:fee.publicKey,feeWalletTokenAta:mainFeeAta,
        allowedToken:pda('JUPITER_LEND','ALLOWED_TOKEN',usdc),positionInfo:pda('POSITION_INFO',mainOwner.publicKey,usdc),
        lendingAdmin:w.lendingAdmin,lending:w.lending,supplyTokenReservesLiquidity:w.supplyTokenReservesLiquidity,lendingSupplyPositionOnLiquidity:w.lendingSupplyPositionOnLiquidity,
        rateModel:w.rateModel,vault:w.vault,claimAccount:w.claimAccount,liquidity:w.liquidity,liquidityProgram:w.liquidityProgram,rewardsRateModel:w.rewardsRateModel,
        jupiterLendingProgram:new PublicKey('jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9'),user:mainOwner.publicKey,agent:mainOwner.publicKey,ftokenMint:w.fTokenMint,
        tokenMint:usdc,tokenProgram:TOKEN_PROGRAM_ID,associatedTokenProgram:ASSOCIATED_TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId};
      mainWithdrawAccounts=known;
      const before=await tokens(mainTokenAta);
      const signature=await send(program.methods.withdrawFromJupiter(bn(50_000_000)).accountsStrict(known),[mainOwner]);
      assert.equal(await tokens(mainTokenAta)-before,50_000_000n);return {signature};
    });
    await check('nonzero performance fee transfer is recorded in position accounting',async()=>{
      assert(deposited,'Requires Jupiter position');
      const actual=await tokens(mainFeeAta)-feeBefore;
      const state=await program.account.positionInfo.fetch(pda('POSITION_INFO',mainOwner.publicKey,usdc));
      assert(actual>0n,'Fixture must produce a nonzero fee');
      assert.equal(BigInt(state.performanceFeePaid.toString())-BigInt(paidBefore.toString()),actual);
      return {transferredFee:String(actual),recordedFee:state.performanceFeePaid.toString()};
    });
    await check('mainnet fork: explicitly delegated bot deposits 10 USDC',async()=>{
      assert(mainDepositAccounts && mainWithdrawAccounts,'Owner round trip must complete first');
      await send(program.methods.requestSwitchAgent().accountsStrict({config,smartWallet:mainSmart,user:mainOwner.publicKey,systemProgram:SystemProgram.programId}),[mainOwner]);
      await send(program.methods.switchAgent().accountsStrict({config,smartWallet:mainSmart,user:mainOwner.publicKey,bot:bot.publicKey,systemProgram:SystemProgram.programId}),[bot]);
      const before=await tokens(mainTokenAta);
      const signature=await send(program.methods.depositToJupiter(bn(10_000_000)).accountsStrict({...mainDepositAccounts,agent:bot.publicKey}),[bot]);
      assert.equal(before-await tokens(mainTokenAta),10_000_000n);return {signature};
    });
    await check('mainnet fork: explicitly delegated bot withdraws 5 USDC',async()=>{
      assert(mainWithdrawAccounts,'Requires prepared withdrawal accounts');
      const before=await tokens(mainTokenAta);
      const signature=await send(program.methods.withdrawFromJupiter(bn(5_000_000)).accountsStrict({...mainWithdrawAccounts,agent:bot.publicKey}),[bot]);
      assert.equal(await tokens(mainTokenAta)-before,5_000_000n);return {signature};
    });
  }
} catch(e) {
  results.push({name:'suite setup/execution',status:'FAIL',error:errorInfo(e)});
  console.error(e);
} finally {
  const summary={rpc,programId:program.programId.toBase58(),runAt:new Date().toISOString(),
    passed:results.filter(x=>x.status==='PASS').length,failed:results.filter(x=>x.status==='FAIL').length,results};
  const output=process.env.TEST_REPORT || path.join(root,'surfpool-test-results.json');
  await fs.writeFile(output,JSON.stringify(summary,null,2));
  console.log(JSON.stringify({programId:summary.programId,passed:summary.passed,failed:summary.failed,report:output}));
  process.exitCode=summary.failed?1:0;
}
