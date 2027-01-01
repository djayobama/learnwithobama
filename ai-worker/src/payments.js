const PLANS = Object.freeze({
  plus: { amount: 2000, days: 30 },
  premium: { amount: 4000, days: 30 }
});
const json = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" }
});
const clean = (value, max=200) => typeof value === "string" ? value.trim().slice(0,max) : "";

function databaseConfigured(env) {
  if (!env.LL_DB) throw new Error("Payment records are not configured yet.");
}
function configured(env) {
  databaseConfigured(env);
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
    if (current) return { plan:current.plan, expiresAt:current.expires_at, alreadyApplied:true };
    // Recover safely if a previous request marked the payment successful but failed
    // before writing its entitlement. Derive expiry from the original paid_at value.
    const paid = await env.LL_DB.prepare("SELECT paid_at FROM payments WHERE reference=?").bind(reference).first();
    if (!paid?.paid_at) throw new Error("The payment record needs reconciliation.");
    const started = paid.paid_at;
    const expires = new Date(Date.parse(started)+plan.days*86400000).toISOString();
    await env.LL_DB.prepare("INSERT INTO entitlements (uid,plan,status,starts_at,expires_at,updated_at) VALUES (?,?,'active',?,?,?) ON CONFLICT(uid) DO NOTHING")
      .bind(uid,planName,started,expires,started).run();
    const recovered = await env.LL_DB.prepare("SELECT plan,expires_at FROM entitlements WHERE uid=?").bind(uid).first();
    return { plan:recovered?.plan || planName, expiresAt:recovered?.expires_at || expires, alreadyApplied:true };
  }
  if (pending.status !== "pending") throw new Error("This payment is no longer pending.");
  const now = new Date();
  const started = now.toISOString();
  const claimed = await env.LL_DB.prepare(
    "UPDATE payments SET status='success',paid_at=?,channel=? WHERE reference=? AND uid=? AND plan=? AND status='pending'"
  ).bind(started,clean(tx.channel,40),reference,uid,planName).run();
  if (Number(claimed?.meta?.changes || 0) !== 1) {
    const latest = await env.LL_DB.prepare("SELECT status FROM payments WHERE reference=?").bind(reference).first();
    if (latest?.status === "success") return activateVerified(env,tx,uid,planName);
    throw new Error("This payment could not be safely applied. Please retry verification.");
  }
  // Stack renewals onto any still-active period and never downgrade an active
  // Premium period when a Plus payment is made.
  const expires = new Date(now.getTime()+plan.days*86400000).toISOString();
  await env.LL_DB.prepare(`INSERT INTO entitlements (uid,plan,status,starts_at,expires_at,updated_at)
    VALUES (?,?,'active',?,?,?)
    ON CONFLICT(uid) DO UPDATE SET
      plan=CASE WHEN entitlements.status='active' AND entitlements.expires_at>excluded.starts_at
        THEN CASE WHEN entitlements.plan='premium' OR excluded.plan='premium' THEN 'premium' ELSE 'plus' END
        ELSE excluded.plan END,
      starts_at=CASE WHEN entitlements.status='active' AND entitlements.expires_at>excluded.starts_at
        THEN entitlements.starts_at ELSE excluded.starts_at END,
      expires_at=CASE WHEN entitlements.status='active' AND entitlements.expires_at>excluded.starts_at
        THEN strftime('%Y-%m-%dT%H:%M:%fZ',entitlements.expires_at,'+30 days')
        ELSE excluded.expires_at END,
      status='active',updated_at=excluded.updated_at`)
    .bind(uid,planName,started,expires,started).run();
  const applied = await env.LL_DB.prepare("SELECT plan,expires_at FROM entitlements WHERE uid=?").bind(uid).first();
  return { plan:applied.plan, expiresAt:applied.expires_at };
}
export async function verifyWebhookSignature(rawBytes, headers, env) {
  const modernHeader = headers.get("paystack-signature") || "";
  const webhookSecret = env.PAYSTACK_WEBHOOK_SECRET || "";
  // If the modern header is present, it must validate with the modern signing
  // secret. Never downgrade to the legacy API-key signature on a bad modern header.
  if (modernHeader) {
    if (!webhookSecret.startsWith("whsec_")) return false;
    let timestamp = null;
    const signatures = [];
    for (const part of modernHeader.split(",")) {
      const [key, ...rest] = part.trim().split("=");
      const value = rest.join("=");
      if (key === "t") {
        if (timestamp !== null || !/^\d{1,12}$/.test(value)) return false;
        timestamp = Number(value);
      } else if (key === "v1") {
        const colon = value.indexOf(":");
        if (colon > 0) signatures.push(value.slice(colon+1));
      }
    }
    if (timestamp === null || Math.abs(Math.floor(Date.now()/1000)-timestamp)>300 ||
        !signatures.length || signatures.some(sig=>!/^[a-f0-9]{128}$/.test(sig))) return false;
    const prefix = new TextEncoder().encode(String(timestamp)+".");
    const message = new Uint8Array(prefix.length+rawBytes.length);
    message.set(prefix); message.set(rawBytes,prefix.length);
    const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(webhookSecret),
      {name:"HMAC",hash:"SHA-512"},false,["sign"]);
    const digest = new Uint8Array(await crypto.subtle.sign("HMAC",key,message));
    const expected = Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
    return signatures.some(sig=>constantTimeEqual(sig,expected));
  }

  // Backward-compatible Paystack legacy signature, until modern signatures are confirmed active.
  const legacy = headers.get("x-paystack-signature") || "";
  if (!legacy || !env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_") || !/^[a-f0-9]{128}$/.test(legacy)) return false;
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(env.PAYSTACK_SECRET_KEY),
    {name:"HMAC",hash:"SHA-512"},false,["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC",key,rawBytes));
  const expected = Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
  return constantTimeEqual(legacy,expected);
}
function constantTimeEqual(a,b) {
  let diff=a.length^b.length;
  for(let i=0;i<Math.max(a.length,b.length);i++) diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
  return diff===0;
}
export async function handlePaymentWebhook(request, env) {
  try { configured(env); } catch(e) { return new Response("Not configured",{status:503}); }
  const rawBytes = new Uint8Array(await request.arrayBuffer());
  if(rawBytes.length>256000) return new Response("Payload too large",{status:413});
  if(!await verifyWebhookSignature(rawBytes,request.headers,env)) return new Response("Invalid signature",{status:401});
  let event;
  try { event=JSON.parse(new TextDecoder().decode(rawBytes)); }
  catch(e) { return new Response("Invalid JSON",{status:400}); }
  const eventIdentity = event?.data?.id ? String(event.data.id) : String(event?.data?.reference||"");
  const eventId = clean(String(event?.event||"unknown")+":"+eventIdentity,140);
  if (!eventId) return new Response("Missing event identity",{status:400});
  try {
    await env.LL_DB.prepare("INSERT INTO webhook_events (event_id,received_at) VALUES (?,?)")
      .bind(eventId,new Date().toISOString()).run();
  } catch(e) {
    const message=String(e?.message||"").toLowerCase();
    if(message.includes("unique")||message.includes("constraint")) return new Response("OK",{status:200});
    return new Response("Could not record event",{status:503});
  }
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
    const path = new URL(request.url).pathname;
    if (path.endsWith("/payments/entitlement")) {
      if (request.method !== "GET") return json({error:"Use GET."},405);
      databaseConfigured(env);
      const row = await env.LL_DB.prepare("SELECT plan,status,starts_at,expires_at FROM entitlements WHERE uid=?")
        .bind(uid).first();
      const active = !!row && row.status === "active" && Date.parse(row.expires_at) > Date.now();
      return json({ plan:active ? row.plan : "free", status:active ? "active" : "inactive",
        startsAt:active ? row.starts_at : null, expiresAt:active ? row.expires_at : null });
    }
    configured(env);
    if (request.method !== "POST") return json({error:"Use POST."},405);
    const body = await request.json();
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
