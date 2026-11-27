import {randomUUID} from 'node:crypto';
import {PublicKey} from '@solana/web3.js';
import {TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync as ata,createAssociatedTokenAccountIdempotentInstruction as createAta,createTransferInstruction} from '@solana/spl-token';
import {spendPlan,assertSpendPlan} from './spend-logic.mjs';
import {swapUnits,swapAmount,SWAP_DECIMALS} from './swap-logic.mjs';
export function createSpendAdapter({program,readState,earnAdapters,tokens,clock=Date.now,nativeFeeReserveLamports=5000000n}){
 const approvals=new Map();
 const pda=(seed,owner)=>PublicKey.findProgramAddressSync([Buffer.from(seed),owner.toBuffer()],program.programId)[0];
 async function plan(owner,asset,n){
  const state=await readState(owner),decimals=SWAP_DECIMALS[asset];
  if(asset==='SOL'){const wallet=BigInt(state.solLamports??Math.round(state.sol*1e9));if(wallet-n<nativeFeeReserveLamports)throw Error('Keep SOL for network fees');return {...spendPlan({wallet,bank:0n,earned:0n,principal:0n,feeBps:0},n),asset,protocol:null,decimals};}
  const h=state.holdings[asset],position=state.positions[asset],protocol=position?.protocol||null;
  const earned=BigInt(h.earnUnits),principal=earned-BigInt(h.unrealizedProfitUnits),fees=protocol?state.earn.fees[protocol]:null;
  const feeBps=earned>0n?(state.earn.mode==='simple'?fees?.simpleBps:fees?.proBps):0;
  if(earned>0n&&feeBps===undefined)throw Error('Earn fee information unavailable');
  return {...spendPlan({wallet:BigInt(h.availableUnits),bank:BigInt(h.smartWalletUnits),earned,principal,feeBps:feeBps||0},n),asset,protocol,decimals};
 }
 function view(p){return {fromWallet:swapAmount(p.fromWallet,p.decimals),fromSmartWallet:swapAmount(p.fromBank,p.decimals),fromEarn:swapAmount(p.fromEarn,p.decimals),estimatedEarnFee:swapAmount(p.fee,p.decimals),earnFeeBps:p.feeBps,asset:p.asset,protocol:p.protocol};}
 async function bankTransfer(owner,asset,n){const mint=new PublicKey(tokens[asset].mint),bank=pda('BANK_SMART_WALLET',owner),smart=pda('SMART_WALLET',owner),dest=ata(mint,owner);const transfer=createTransferInstruction(ata(mint,bank,true),dest,bank,n);
  return [createAta(owner,dest,owner,mint),await program.methods.executeInstruction(transfer.programId,transfer.keys,transfer.data).accountsStrict({smartWallet:smart,user:owner}).remainingAccounts([...transfer.keys.map(x=>({...x,isSigner:x.pubkey.equals(bank)?false:x.isSigner})),{pubkey:TOKEN_PROGRAM_ID,isSigner:false,isWritable:false}]).instruction()];
 }
 async function instructions(owner,p){const result=[];if(p.fromBank>0n)result.push(...await bankTransfer(owner,p.asset,p.fromBank));if(p.fromEarn>0n){if(!p.protocol)throw Error('No supported Earn position');result.push(...await earnAdapters.build(owner,p.asset,p.protocol,'withdraw',p.fromEarn));}return result;}
 async function preview(body){
  if(Object.keys(body).some(k=>!['owner','asset','amount','to'].includes(k)))throw Error('Unexpected spend field');
  const owner=new PublicKey(body.owner),to=new PublicKey(body.to);if(owner.equals(to))throw Error('Choose a different recipient');
  if(!Object.hasOwn(SWAP_DECIMALS,body.asset))throw Error('Unsupported spend asset');
  const n=swapUnits(body.amount,SWAP_DECIMALS[body.asset]),p=await plan(owner,body.asset,n);
  for(const [id,r] of approvals)if(r.expiresAt<clock())approvals.delete(id);if(approvals.size>=100)throw Error('Too many pending reviews');
  const id=randomUUID(),expiresAt=clock()+120000;approvals.set(id,{owner:owner.toBase58(),to:to.toBase58(),asset:body.asset,n,plan:p,expiresAt});
  return {id,expiresAt,...view(p)};
 }
 async function approve(id,owner,asset,n,to){const a=approvals.get(id);if(!a||a.expiresAt<=clock())throw Error('Payment review expired. Review again.');
  if(a.owner!==owner.toBase58()||a.asset!==asset||a.n!==n||a.to!==to.toBase58())throw Error('Payment does not match the approved review');
  const p=await plan(owner,asset,n);assertSpendPlan(a.plan,p);return {plan:p,expiresAt:a.expiresAt};
 }
 return {plan,view,instructions,preview,approve,consume(id){const a=approvals.get(id);if(!a||a.expiresAt<=clock())throw Error('Payment review expired or already used. Review again.');approvals.delete(id);}};
}
