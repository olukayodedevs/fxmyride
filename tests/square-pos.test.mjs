import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSquarePosLinks} from '../src/square-pos.mjs';

const input={clientId:'sq0idp-example12345',callbackUrl:'https://staging.example.com/square-pos-return',amountCents:12345,invoiceId:'00000000-0000-0000-0000-000000000001'};

test('Square web handoff includes verified CAD invoice amount and callback',()=>{
 const {ios,android}=buildSquarePosLinks(input);
 assert.match(ios,/^square-commerce-v1:\/\/payment\/create\?data=/);
 const data=JSON.parse(decodeURIComponent(ios.split('?data=')[1]));
 assert.equal(data.amount_money.amount,'12345');
 assert.equal(data.amount_money.currency_code,'CAD');
 assert.equal(data.callback_url,input.callbackUrl);
 assert.equal(data.client_id,input.clientId);
 assert.equal(data.state,input.invoiceId);
 assert.deepEqual(data.options.supported_tender_types,['CREDIT_CARD']);
 assert.equal(data.options.clear_default_fees,true);
 assert.match(android,/^intent:#Intent;/);
 assert.match(android,/i\.com\.squareup\.pos\.TOTAL_AMOUNT=12345;/);
 assert.match(android,/S\.com\.squareup\.pos\.CURRENCY_CODE=CAD;/);
 assert.match(android,/S\.com\.squareup\.pos\.WEB_CALLBACK_URI=https:\/\/staging\.example\.com\/square-pos-return;/);
});
test('Reject unsafe or invalid Square app handoff configuration',()=>{
 for(const change of [{clientId:'bad;inject'},{callbackUrl:'http://localhost:3000/square-pos-return'},{callbackUrl:'https://example.org/not-the-return'},{callbackUrl:'https://example.org/square-pos-return?x=1'},{amountCents:0},{amountCents:1.5},{invoiceId:'not-a-uuid'}]){
  assert.throws(()=>buildSquarePosLinks({...input,...change}));
 }
});
