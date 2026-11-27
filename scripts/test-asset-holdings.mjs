import assert from 'node:assert/strict';
import {assetHolding} from './asset-holdings.mjs';
assert.equal(assetHolding(0n,0n,107000000n,100000000n,6).totalUnits,'107000000');
assert.equal(assetHolding(0n,0n,107000000n,100000000n,6).unrealizedProfit,7);
assert.equal(assetHolding(20000000n,3000000n,27000000n,25000000n,6).total,50);
assert.equal(assetHolding(0n,100000000n,0n,0n,6).total,100);
assert.equal(assetHolding(1n,2n,9007199254740999n,9007199254740998n,9).totalUnits,'9007199254741002');
assert.equal(assetHolding(0n,0n,99000000n,100000000n,6).unrealizedProfit,-1);
console.log('PASS exact base-unit portfolio accounting, accrued returns and losses');
