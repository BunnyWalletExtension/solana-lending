import assert from 'node:assert/strict';
import {spendPlan,spendCapacity,assertSpendPlan} from './spend-logic.mjs';
const balances={wallet:10n,bank:5n,earned:107n,principal:100n,feeBps:1000};
assert.equal(spendCapacity(balances).spendable,122n); // fee rounds down in base units.
assert.deepEqual(spendPlan(balances,12n),{fromWallet:10n,fromBank:2n,fromEarn:0n,fee:0n,feeBps:0,spendable:122n});
const larger={wallet:10000000n,bank:5000000n,earned:107000000n,principal:100000000n,feeBps:1000};
const plan=spendPlan(larger,20000000n);assert.equal(plan.fromEarn,5000000n);assert.equal(plan.fee,700000n);assert.equal(plan.spendable,121300000n);
assert.throws(()=>spendPlan(larger,122000000n),/spendable/);assert.throws(()=>spendPlan(larger,0n));
assertSpendPlan({...plan,protocol:'jupiter'},{...plan,protocol:'jupiter'});
assert.throws(()=>assertSpendPlan(plan,{...plan,fromEarn:plan.fromEarn+1n}),/changed/);
assert.throws(()=>assertSpendPlan({...plan,protocol:'jupiter'},{...plan,protocol:'wasabi'}),/changed/);
assert.throws(()=>assertSpendPlan(plan,{...plan,feeBps:2000}),/changed/);
console.log('PASS fee-aware spend capacity, wallet/bank/Earn order and funding review binding');
