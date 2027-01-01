const PLANS = Object.freeze({
  plus: { amount: 2000, days: 30 },
  premium: { amount: 4000, days: 30 }
});
const json = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" }
});
const clean = (value, max=200) => typeof value === "string" ? value.trim().slice(0,max) : "";

function configured(env) {
  if (!env.LL_DB) throw new Error("Payment records are not configured yet.");
  if (!env.PAYSTACK_SECRET_KEY || !env.PAYSTACK_SECRET_KEY.startsWith("sk_test_")) {
    throw new Error("Paystack test mode is not configured.");
  }
}
async function verifyAtPaystack(env, reference) {
  configured(env);
  const response = await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference), {
    headers: { authorization:"Bearer "+env.PAYSTACK_SECRET_KEY, accept:"application/json" }
  });
  const payload = await response.json().catch(()=>({}));
  if (!response.ok || payload.status !== true || !payload.data) throw new Error("Paystack could not verify this transaction.");
  return payload.data;
}
async function activateVerified(env, tx, uid, planName) {
  const plan = PLANS[planName];
  if (!plan || tx.status !== "success" || tx.currency !== "GHS" ||
      Number(tx.amount) !== plan.amount ||
      String(tx.metadata?.uid || "") !== uid ||
      String(tx.metadata?.plan || "") !== planName) {
    throw new Error("The verified payment does not match the account and plan.");
  }
  const reference = clean(tx.reference,100);
  const pending = await env.LL_DB.prepare(
    "SELECT uid,plan,status FROM payments WHERE reference=?"
  ).bind(reference).first();
  if (!pending || pending.uid !== uid || pending.plan !== planName) {
    throw new Error("No matching pending payment was found.");
  }
  if (pending.status === "success") {
    const current = await env.LL_DB.prepare(
      "SELECT plan,expires_at FROM entitlements WHERE uid=?"
    ).bind(uid).first();
    return { plan:planName, expiresAt:current?.expires_at || null, alreadyApplied:true };
  }
  const now = new Date();
  const started = now.toISOString();
  const expires = new Date(now.getTime()+plan.days*86400000).toISOString();
  await env.LL_DB.batch([
    env.LL_DB.prepare("UPDATE payments SET status='success',paid_at=?,channel=? WHERE reference=? AND uid=? AND status='pending'")
      .bind(started,clean(tx.channel,40),reference,uid),
    env.LL_DB.prepare("INSERT INTO entitlements (uid,plan,status,starts_at,expires_at,updated_at) VALUES (?,?,'active',?,?,?) ON CONFLICT(uid) DO UPDATE SET plan=excluded.plan,status='active',starts_at=excluded.starts_at,expires_at=excluded.expires_at,updated_at=excluded.updated_at")
      .bind(uid,planName,started,expires,started)
  ]);
  return { plan:planName, expiresAt:expires };
}
export async function handlePaymentWebhook(request, env) {
  try { configured(env); } catch(e) { return new Response("Not configured",{status:503}); }
  const raw = await request.text();
  const supplied = request.headers.get("x-paystack-signature") || "";
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(env.PAYSTACK_SECRET_KEY),
    {name:"HMAC",hash:"SHA-512"},false,["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw)));
  const expected = Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  let diff = supplied.length ^ expected.length;
  for (let i=0;i<Math.max(supplied.length,expected.length);i++) {
    diff |= (supplied.charCodeAt(i)||0) ^ (expected.charCodeAt(i)||0);
  }
  if (diff !== 0) return new Response("Invalid signature",{status:401});
  let event;
  try { event=JSON.parse(raw); } catch(e) { return new Response("Invalid JSON",{status:400}); }
  const eventId = clean(event?.data?.id ? String(event.data.id) : String(event?.data?.reference||""),100);
  if (!eventId) return new Response("Missing event identity",{status:400});
  try {
    await env.LL_DB.prepare("INSERT INTO webhook_events (event_id,received_at) VALUES (?,?)")
      .bind(eventId,new Date().toISOString()).run();
  } catch(e) { return new Response("OK",{status:200}); }
  if (event.event === "charge.success" && event.data?.reference) {
    try {
      const tx = await verifyAtPaystack(env,String(event.data.reference));
      const uid = clean(tx.metadata?.uid,128), plan = clean(tx.metadata?.plan,20);
      await activateVerified(env,tx,uid,plan);
    } catch(e) {
      await env.LL_DB.prepare("DELETE FROM webhook_events WHERE event_id=?").bind(eventId).run();
      return new Response("Verification pending",{status:503});
    }
  }
  return new Response("OK",{status:200});
}
export async function handlePaymentRequest(request, env, uid, email) {
  try {
    configured(env);
    const body = await request.json();
    const path = new URL(request.url).pathname;
    if (path.endsWith("/payments/initialize")) {
      const planName = clean(body.plan,20), plan = PLANS[planName];
      if (!plan) return json({error:"Choose Plus or Premium."},400);
      if (!email || !email.includes("@")) return json({error:"A valid account email is required."},400);
      const reference = "ll_"+crypto.randomUUID().replaceAll("-","");
      const created = new Date().toISOString();
      await env.LL_DB.prepare("INSERT INTO payments (reference,uid,plan,amount,currency,status,created_at) VALUES (?,?,?,?,?,'pending',?)")
        .bind(reference,uid,planName,plan.amount,"GHS",created).run();
      const response = await fetch("https://api.paystack.co/transaction/initialize",{
        method:"POST",
        headers:{authorization:"Bearer "+env.PAYSTACK_SECRET_KEY,"content-type":"application/json",accept:"application/json"},
        body:JSON.stringify({
          email,amount:plan.amount,currency:"GHS",reference,
          callback_url:"https://djayobama.github.io/learnwithobama/",
          metadata:{uid,plan:planName}
        })
      });
      const result = await response.json().catch(()=>({}));
      if (!response.ok || result.status !== true || !result.data?.authorization_url) {
        await env.LL_DB.prepare("UPDATE payments SET status='failed' WHERE reference=?").bind(reference).run();
        return json({error:"Paystack test checkout could not be initialized."},502);
      }
      await env.LL_DB.prepare("UPDATE payments SET access_code=? WHERE reference=?")
        .bind(clean(result.data.access_code,100),reference).run();
      return json({authorizationUrl:result.data.authorization_url,reference,mode:"test"});
    }
    if (path.endsWith("/payments/verify")) {
      const reference = clean(body.reference,100);
      if (!/^ll_[a-f0-9]{32}$/.test(reference)) return json({error:"Invalid payment reference."},400);
      const pending = await env.LL_DB.prepare("SELECT uid,plan FROM payments WHERE reference=?")
        .bind(reference).first();
      if (!pending || pending.uid !== uid) return json({error:"Payment reference not found for this account."},404);
      const tx = await verifyAtPaystack(env,reference);
      const entitlement = await activateVerified(env,tx,uid,pending.plan);
      return json({verified:true,entitlement});
    }
    return json({error:"Payment route not found."},404);
  } catch(e) {
    return json({error:clean(e?.message,240)||"Payment service unavailable."},503);
  }
}
