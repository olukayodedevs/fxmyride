/* Square Point of Sale mobile-web handoff. No payment status is trusted or written here. */
export function buildSquarePosLinks({clientId,callbackUrl,amountCents,invoiceId}){
 if(typeof clientId!=='string'||!/^[a-zA-Z0-9_-]{8,128}$/.test(clientId))throw Error('Set a valid Square POS application ID.');
 const callback=new URL(callbackUrl);
 if(callback.protocol!=='https:'||callback.pathname!=='/square-pos-return'||callback.search||callback.hash||callback.username||callback.password)throw Error('Square POS callback must be an HTTPS /square-pos-return URL.');
 if(!Number.isSafeInteger(amountCents)||amountCents<1||amountCents>100000000)throw Error('Choose a valid outstanding balance.');
 if(typeof invoiceId!=='string'||!/^[a-f0-9-]{36}$/i.test(invoiceId))throw Error('Choose a valid invoice.');
 const note='FxMyRide invoice '+invoiceId.slice(0,8).toUpperCase();
 const data={amount_money:{amount:String(amountCents),currency_code:'CAD'},callback_url:callback.href,client_id:clientId,version:'1.3',state:invoiceId,notes:note,options:{supported_tender_types:['CREDIT_CARD'],clear_default_fees:true,auto_return:true}};
 const ios='square-commerce-v1://payment/create?data='+encodeURIComponent(JSON.stringify(data));
 const android='intent:#Intent;action=com.squareup.pos.action.CHARGE;package=com.squareup;S.com.squareup.pos.WEB_CALLBACK_URI='+callback.href+';S.com.squareup.pos.CLIENT_ID='+clientId+';S.com.squareup.pos.API_VERSION=v2.1;i.com.squareup.pos.TOTAL_AMOUNT='+amountCents+';S.com.squareup.pos.CURRENCY_CODE=CAD;S.com.squareup.pos.TENDER_TYPES=com.squareup.pos.TENDER_CARD;S.com.squareup.pos.NOTE='+encodeURIComponent(note)+';S.com.squareup.pos.REQUEST_METADATA='+invoiceId+';end';
 return {ios,android};
}
