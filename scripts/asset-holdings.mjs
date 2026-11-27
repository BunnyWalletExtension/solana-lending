// Value receipt tokens once in their underlying asset; do not add shares or principal again.
export function assetHolding(available,smartWallet,earned,principal,decimals){
 const total=available+smartWallet+earned,profit=earned-principal,scale=10**decimals;
 return {available:Number(available)/scale,smartWallet:Number(smartWallet)/scale,earn:Number(earned)/scale,total:Number(total)/scale,principal:Number(principal)/scale,unrealizedProfit:Number(profit)/scale,
  availableUnits:String(available),smartWalletUnits:String(smartWallet),earnUnits:String(earned),totalUnits:String(total),unrealizedProfitUnits:String(profit)};
}
