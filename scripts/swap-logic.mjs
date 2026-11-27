export const SWAP_DECIMALS={SOL:9,WSOL:9,USDC:6,USDT:6};
export function swapUnits(value,decimals){
 if(typeof value!=='string'||!new RegExp(`^\\d{1,12}(\\.\\d{1,${decimals}})?$`).test(value))throw Error('Enter a valid token amount');
 const [w,f='']=value.split('.'),n=BigInt(w)*10n**BigInt(decimals)+BigInt(f.padEnd(decimals,'0'));
 if(n<=0n||n>18446744073709551615n)throw Error('Amount is out of range');return n;
}
export function swapAmount(n,d){const scale=10n**BigInt(d);return `${n/scale}.${String(n%scale).padStart(d,'0')}`;}
export function validateSwapInput(body){
 if(!body||Object.keys(body).some(k=>!['owner','inputAsset','outputAsset','amount','slippageBps'].includes(k)))throw Error('Unexpected swap field');
 if(!Object.hasOwn(SWAP_DECIMALS,body.inputAsset)||!Object.hasOwn(SWAP_DECIMALS,body.outputAsset)||body.inputAsset===body.outputAsset)throw Error('Choose two different supported tokens');
 if(![10,50,100].includes(body.slippageBps))throw Error('Choose 0.1%, 0.5% or 1% slippage');
 const units=swapUnits(body.amount,SWAP_DECIMALS[body.inputAsset]);if(body.inputAsset==='SOL'&&units>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Native SOL amount is out of range');return units;
}
export function checkedQuote(data,{inputMint,outputMint,inputUnits,slippageBps}){
 if(!data?.success||!data.data)throw Error('No swap route is available');
 const q=data.data;
 if(q.referrerAmount&&q.referrerAmount!=='0')throw Error('Unexpected swap referral fee');
 if(q.actualInputAmount&&q.actualInputAmount!==String(inputUnits))throw Error('Swap input amount changed');
 if(q.swapType!=='BaseIn'||q.inputMint!==inputMint||q.outputMint!==outputMint||q.inputAmount!==String(inputUnits)||q.slippageBps!==slippageBps)throw Error('Swap quote does not match your request');
 if(!/^\d+$/.test(q.outputAmount)||!/^\d+$/.test(q.otherAmountThreshold))throw Error('Invalid swap output');
 const output=BigInt(q.outputAmount),minimum=BigInt(q.otherAmountThreshold);
 if(output<=0n||minimum<=0n||minimum>output||minimum<output*BigInt(10000-slippageBps)/10000n)throw Error('Invalid minimum received');
 if(!Array.isArray(q.routePlan)||!q.routePlan.length||q.routePlan.length>4)throw Error('Unsupported swap route');
 let previous=inputMint;for(const hop of q.routePlan){if(hop.inputMint!==previous||typeof hop.poolId!=='string')throw Error('Broken swap route');previous=hop.outputMint;}
 if(previous!==outputMint)throw Error('Swap route ends in the wrong token');return q;
}
