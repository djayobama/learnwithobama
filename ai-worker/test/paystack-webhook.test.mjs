import test from "node:test";
import assert from "node:assert/strict";
import { verifyWebhookSignature, handlePaymentRequest } from "../src/payments.js";

const encoder = new TextEncoder();
async function hmac(secret, message) {
  const key = await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-512"},false,["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC",key,message));
  return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
function headers(name,value) { return new Headers({[name]:value}); }

test("accepts Paystack timestamped signing-secret signature",async()=>{
  const secret="whsec_test_example_secret";
  const raw=encoder.encode('{"event":"charge.failed","data":{"amount":2000}}');
  const timestamp=Math.floor(Date.now()/1000);
  const signature=await hmac(secret,encoder.encode(timestamp+"."+new TextDecoder().decode(raw)));
  const header="t="+timestamp+",v1=whk_test:"+signature;
  assert.equal(await verifyWebhookSignature(raw,headers("Paystack-Signature",header),{
    PAYSTACK_WEBHOOK_SECRET:secret,PAYSTACK_SECRET_KEY:"sk_test_example"
  }),true);
});

test("rejects timestamped signature outside the five-minute window",async()=>{
  const secret="whsec_test_example_secret";
  const raw=encoder.encode('{"event":"charge.failed"}');
  const timestamp=Math.floor(Date.now()/1000)-301;
  const signature=await hmac(secret,encoder.encode(timestamp+"."+new TextDecoder().decode(raw)));
  assert.equal(await verifyWebhookSignature(raw,headers("Paystack-Signature","t="+timestamp+",v1=whk_test:"+signature),{
    PAYSTACK_WEBHOOK_SECRET:secret,PAYSTACK_SECRET_KEY:"sk_test_example"
  }),false);
});

test("rejects a modified raw body",async()=>{
  const secret="whsec_test_example_secret";
  const raw=encoder.encode('{"event":"charge.failed"}');
  const timestamp=Math.floor(Date.now()/1000);
  const signature=await hmac(secret,encoder.encode(timestamp+"."+new TextDecoder().decode(raw)));
  assert.equal(await verifyWebhookSignature(encoder.encode('{"event":"charge.success"}'),
    headers("Paystack-Signature","t="+timestamp+",v1=whk_test:"+signature),{
      PAYSTACK_WEBHOOK_SECRET:secret,PAYSTACK_SECRET_KEY:"sk_test_example"
    }),false);
});

test("supports legacy X-Paystack-Signature while the signing secret is not active",async()=>{
  const secret="sk_test_example_secret";
  const raw=encoder.encode('{"event":"charge.failed"}');
  const signature=await hmac(secret,raw);
  assert.equal(await verifyWebhookSignature(raw,headers("X-Paystack-Signature",signature),{
    PAYSTACK_SECRET_KEY:secret
  }),true);
});

test("rejects malformed or unsigned webhook headers",async()=>{
  const raw=encoder.encode('{"event":"charge.failed"}');
  assert.equal(await verifyWebhookSignature(raw,headers("Paystack-Signature","t=nope,v1=whk_x:bad"),{
    PAYSTACK_WEBHOOK_SECRET:"whsec_test",PAYSTACK_SECRET_KEY:"sk_test_x"
  }),false);
  assert.equal(await verifyWebhookSignature(raw,new Headers(),{
    PAYSTACK_WEBHOOK_SECRET:"whsec_test",PAYSTACK_SECRET_KEY:"sk_test_x"
  }),false);
});


test("does not downgrade a present modern signature to the legacy API-key signature",async()=>{
  const secret="sk_test_example_secret";
  const raw=encoder.encode('{"event":"charge.failed"}');
  const legacy=await hmac(secret,raw);
  assert.equal(await verifyWebhookSignature(raw,new Headers({
    "Paystack-Signature":"t=bad,v1=whk_test:bad",
    "X-Paystack-Signature":legacy
  }),{PAYSTACK_SECRET_KEY:secret}),false);
  assert.equal(await verifyWebhookSignature(raw,new Headers({
    "Paystack-Signature":"t=bad,v1=whk_test:bad",
    "X-Paystack-Signature":legacy
  }),{PAYSTACK_SECRET_KEY:secret,PAYSTACK_WEBHOOK_SECRET:"whsec_test"}),false);
});


test("membership lookup returns Free without requiring a Paystack secret",async()=>{
  const db={prepare(sql){return {bind(uid){return {async first(){assert.equal(uid,"student-1");return null;}}}}}};
  const response=await handlePaymentRequest(new Request("https://worker.example/api/payments/entitlement"),{LL_DB:db},"student-1","");
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{plan:"free",status:"inactive",startsAt:null,expiresAt:null});
});

test("membership lookup treats expired entitlements as Free",async()=>{
  const db={prepare(){return {bind(){return {async first(){return {
    plan:"premium",status:"active",starts_at:"2026-01-01T00:00:00.000Z",expires_at:"2026-02-01T00:00:00.000Z"
  };}}}}}};
  const response=await handlePaymentRequest(new Request("https://worker.example/api/payments/entitlement"),{LL_DB:db},"student-2","");
  assert.equal(response.status,200);
  assert.equal((await response.json()).plan,"free");
});

test("membership endpoint rejects POST requests",async()=>{
  const response=await handlePaymentRequest(new Request("https://worker.example/api/payments/entitlement",{method:"POST",headers:{"content-type":"application/json"},body:"{}"}),{LL_DB:{}}, "student-3","");
  assert.equal(response.status,405);
});
