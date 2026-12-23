const {onCall,HttpsError}=require("firebase-functions/v2/https");
const {defineSecret,defineString}=require("firebase-functions/params");
const {initializeApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue,Timestamp}=require("firebase-admin/firestore");
const crypto=require("node:crypto");

initializeApp();
const db=getFirestore();
const resendApiKey=defineSecret("RESEND_API_KEY");
const otpHashSecret=defineSecret("OTP_HASH_SECRET");
const mailFrom=defineString("MAIL_FROM");

function requireRecentVerifiedUser(request){
  if(!request.auth) throw new HttpsError("unauthenticated","Please sign in again.");
  if(request.auth.token.email_verified!==true) throw new HttpsError("permission-denied","Verify your email address first.");
  const authTime=Number(request.auth.token.auth_time||0);
  if(!authTime||Date.now()/1000-authTime>10*60) throw new HttpsError("failed-precondition","For your security, sign in again before changing your password.");
  return request.auth.uid;
}
function digest(uid,code){
  return crypto.createHmac("sha256",otpHashSecret.value()).update(uid+":"+code).digest("hex");
}
async function sendEmail(to,subject,html){
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+resendApiKey.value(),"Content-Type":"application/json"},body:JSON.stringify({from:mailFrom.value(),to:[to],subject,html})});
  if(!response.ok) throw new Error("Email provider rejected the message ("+response.status+").");
}
exports.requestPasswordChangeCode=onCall({secrets:[resendApiKey,otpHashSecret],maxInstances:5},async request=>{
  const uid=requireRecentVerifiedUser(request);
  const user=await getAuth().getUser(uid);
  if(!user.email||!user.emailVerified) throw new HttpsError("failed-precondition","A verified email address is required.");
  const ref=db.collection("passwordChangeChallenges").doc(uid);
  const snap=await ref.get();
  if(snap.exists){
    const previous=snap.data();
    const last=previous.createdAt&&previous.createdAt.toMillis?previous.createdAt.toMillis():0;
    if(Date.now()-last<60*1000) throw new HttpsError("resource-exhausted","Please wait one minute before requesting another code.");
  }
  const code=String(crypto.randomInt(0,1000000)).padStart(6,"0");
  await ref.set({codeHash:digest(uid,code),createdAt:FieldValue.serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+10*60*1000),attempts:0});
  try{
    await sendEmail(user.email,"Your LET’S LEARN password verification code",
      '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>LET’S LEARN</h2><p>Use this code to confirm your password change:</p><p style="font-size:30px;font-weight:bold;letter-spacing:8px">'+code+'</p><p>This code expires in 10 minutes. If you did not request this, you can ignore this email.</p></div>');
  }catch(error){
    await ref.delete();
    console.error("Password code email failed",error);
    throw new HttpsError("unavailable","We could not send the verification email. Please try again later.");
  }
  return {sent:true,expiresInSeconds:600};
});
exports.confirmPasswordChange=onCall({secrets:[resendApiKey],maxInstances:5},async request=>{
  const uid=requireRecentVerifiedUser(request);
  const code=String(request.data&&request.data.code||"").trim();
  const newPassword=String(request.data&&request.data.newPassword||"");
  if(!/^\d{6}$/.test(code)) throw new HttpsError("invalid-argument","Enter the six-digit email code.");
  if(newPassword.length<8||newPassword.length>128) throw new HttpsError("invalid-argument","Your new password must be 8 to 128 characters.");
  const ref=db.collection("passwordChangeChallenges").doc(uid);
  const snap=await ref.get();
  if(!snap.exists) throw new HttpsError("failed-precondition","Request a new verification code first.");
  const challenge=snap.data();
  if(!challenge.expiresAt||challenge.expiresAt.toMillis()<Date.now()){await ref.delete();throw new HttpsError("deadline-exceeded","That code has expired. Request a new one.");}
  if((challenge.attempts||0)>=5){await ref.delete();throw new HttpsError("resource-exhausted","Too many incorrect codes. Request a new code.");}
  const expected=Buffer.from(challenge.codeHash,"hex"),actual=Buffer.from(digest(uid,code),"hex");
  if(expected.length!==actual.length||!crypto.timingSafeEqual(expected,actual)){
    await ref.update({attempts:FieldValue.increment(1)});
    throw new HttpsError("permission-denied","That verification code is incorrect.");
  }
  const user=await getAuth().getUser(uid);
  await getAuth().updateUser(uid,{password:newPassword});
  await ref.delete();
  let confirmationSent=true;
  try{
    await sendEmail(user.email,"Your LET’S LEARN password was changed",
      '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>LET’S LEARN</h2><p>Your account password was successfully changed.</p><p>If you did not make this change, reset your password immediately and contact support.</p></div>');
  }catch(error){confirmationSent=false;console.error("Password change confirmation email failed",error);}
  return {changed:true,confirmationSent};
});
