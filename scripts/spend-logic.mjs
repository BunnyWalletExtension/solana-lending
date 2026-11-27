// Exact, fee-aware sources for one atomic owner-authorized payment.
export function spendCapacity({wallet,bank,earned,principal,feeBps}){
 if(wallet<0n||bank<0n||earned<0n||principal<0n||!Number.isInteger(feeBps)||feeBps<0||feeBps>10000)throw Error('Invalid spend balance');
 const profit=earned>principal?earned-principal:0n,fee=profit*BigInt(feeBps)/10000n,net=earned-fee;
 return {profit,fee,net,spendable:wallet+bank+net};
}
export function spendPlan({wallet,bank,earned,principal,feeBps},amount){
 const {fee,net}=spendCapacity({wallet,bank,earned,principal,feeBps});
 if(amount<=0n)throw Error('Invalid spend amount');
 if(amount>wallet+bank+net)throw Error('Not enough spendable balance after Earn fees');
 const fromWallet=wallet<amount?wallet:amount,remaining=amount-fromWallet,fromBank=bank<remaining?bank:remaining,fromEarn=remaining-fromBank;
 return {fromWallet,fromBank,fromEarn,fee:fromEarn>0n?fee:0n,feeBps:fromEarn>0n?feeBps:0,spendable:wallet+bank+net};
}
export function assertSpendPlan(approved,current){
 if(current.fromEarn>approved.fromEarn||current.fromBank>approved.fromBank||(current.fromEarn>0n&&(current.feeBps>approved.feeBps||current.protocol!==approved.protocol)))throw Error('Funding sources changed. Review the transaction again.');
}
