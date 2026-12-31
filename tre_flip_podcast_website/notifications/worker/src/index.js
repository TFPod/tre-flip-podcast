import * as WebPush from "@portable/web-push";

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", ...headers } });
const plain = (message, status = 200, headers = {}) => new Response(message, { status, headers: { "content-type":"text/plain; charset=utf-8", "cache-control":"no-store", ...headers } });
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2,"0")).join("");
const digest = async value => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
const escapeHtml = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  const allowed = env.PUBLIC_SITE_URL ? new URL(env.PUBLIC_SITE_URL).origin : "";
  const previewAllowed = origin === "https://feature-notifications-founda.tre-flip-podcast.pages.dev";
  const headers = { "vary":"Origin", "access-control-allow-methods":"GET, POST, OPTIONS", "access-control-allow-headers":"Content-Type, Authorization", "access-control-max-age":"86400" };
  if (origin && (origin === allowed || previewAllowed)) headers["access-control-allow-origin"] = origin;
  return headers;
}
function withCors(response, request, env) {
  const headers = new Headers(response.headers);
  for (const [k,v] of Object.entries(corsHeaders(request,env))) headers.set(k,v);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
function readTag(xml, tag) {
  const safe = tag.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const match = xml.match(new RegExp("<"+safe+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+safe+"\\s*>","i"));
  return match ? match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim() : "";
}
function parseFeed(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)].map(m=>{
    const b=m[1], guid=readTag(b,"guid") || (b.match(/<enclosure\b[^>]*\burl\s*=\s*(['"])(.*?)\1/i)||[])[2] || "";
    return {guid,title:readTag(b,"title")||"Untitled episode",url:readTag(b,"link"),summary:readTag(b,"description").slice(0,500)};
  }).filter(x=>x.guid);
}
async function makeToken(env,id) {
  if(!env.NOTIFY_TOKEN_SECRET) throw new Error("NOTIFY_TOKEN_SECRET is missing.");
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.NOTIFY_TOKEN_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("unsubscribe:"+id)));
}
async function sendDiscord(env,event) {
  if(!env.DISCORD_WEBHOOK_URL) return "skipped";
  const r=await fetch(env.DISCORD_WEBHOOK_URL,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({content:"**"+event.type.toUpperCase()+" / THE TRE FLIP PODCAST**\n"+event.title+"\n"+event.url})});
  if(!r.ok) throw new Error("Discord webhook returned "+r.status); return "sent";
}
async function sendEmail(env,to,event,unsubscribeUrl) {
  if(!env.RESEND_API_KEY||!env.NOTIFY_FROM) return "skipped";
  const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json"},body:JSON.stringify({from:env.NOTIFY_FROM,to:[to],subject:(event.type==="episode"?"New episode: ":"New issue: ")+event.title,html:"<p>"+escapeHtml(event.summary||event.title)+"</p><p><a href=\""+escapeHtml(event.url)+"\">Read / listen</a></p><p><a href=\""+escapeHtml(unsubscribeUrl)+"\">Unsubscribe</a></p>",text:(event.summary||event.title)+"\n"+event.url+"\nUnsubscribe: "+unsubscribeUrl})});
  if(!r.ok) throw new Error("Email provider returned "+r.status); return "sent";
}
async function sendPush(env,subscription,event) {
  if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY||!env.VAPID_SUBJECT) return "skipped";
  const result=await WebPush.send({subscription:{endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth_secret}},payload:JSON.stringify({title:event.title,body:event.summary||"A new update from The Tre Flip Podcast.",url:event.url,tag:event.key}),vapid:{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY},ttl:3600});
  return result.kind;
}
async function recordDelivery(env,key,id,channel,status,error=null) {
  await env.DB.prepare("INSERT INTO notification_deliveries (id,event_key,subscriber_id,channel,status,error_code,sent_at) VALUES (?,?,?,?,?,?,CASE WHEN ?='sent' THEN CURRENT_TIMESTAMP ELSE NULL END) ON CONFLICT(event_key,subscriber_id,channel) DO UPDATE SET status=excluded.status,error_code=excluded.error_code,sent_at=excluded.sent_at")
    .bind(crypto.randomUUID(),key,id,channel,status,error,status).run();
}
async function publishEvent(env,event) {
  const inserted=await env.DB.prepare("INSERT OR IGNORE INTO notification_events (event_key,event_type,title,url,summary,source_guid) VALUES (?,?,?,?,?,?)").bind(event.key,event.type,event.title,event.url,event.summary||"",event.guid||null).run();
  if(!inserted.meta?.changes) return false;
  try { await recordDelivery(env,event.key,"system","discord",await sendDiscord(env,event)); }
  catch(e){console.error("Discord delivery failed",e);await recordDelivery(env,event.key,"system","discord","failed","discord_failed");}
  const pref=event.type==="episode"?"wants_episodes":"wants_articles";
  const subs=await env.DB.prepare("SELECT id,email FROM notification_subscribers WHERE status='active' AND "+pref+"=1").all();
  for(const s of subs.results||[]){
    const token=await makeToken(env,s.id),u=new URL("/api/notifications/unsubscribe",env.NOTIFICATION_WORKER_URL);u.searchParams.set("id",s.id);u.searchParams.set("token",token);
    try{await recordDelivery(env,event.key,s.id,"email",await sendEmail(env,s.email,event,u.toString()));}
    catch(e){console.error("Email delivery failed",e);await recordDelivery(env,event.key,s.id,"email","failed","email_failed");}
  }
  const pushes=await env.DB.prepare("SELECT id,endpoint,p256dh,auth_secret FROM notification_push_subscriptions WHERE "+pref+"=1").all();
  for(const p of pushes.results||[]){
    try{
      const result=await sendPush(env,p,event);
      if(result==="gone"){await env.DB.prepare("DELETE FROM notification_push_subscriptions WHERE id=?").bind(p.id).run();continue;}
      await env.DB.prepare("UPDATE notification_push_subscriptions SET last_success_at=CURRENT_TIMESTAMP WHERE id=?").bind(p.id).run();
      await recordDelivery(env,event.key,p.id,"push",result==="sent"?"sent":"skipped");
    }catch(e){console.error("Push delivery failed",e);await recordDelivery(env,event.key,p.id,"push","failed","push_failed");}
  }
  return true;
}
async function pollFeed(env) {
  if(!env.PODCAST_RSS_URL) throw new Error("PODCAST_RSS_URL is not configured.");
  const u=new URL(env.PODCAST_RSS_URL);if(u.protocol!=="https:")throw new Error("RSS URL must use HTTPS.");
  const r=await fetch(u,{headers:{"user-agent":"TreFlipNotifications/1.0"}});if(!r.ok)throw new Error("RSS provider returned "+r.status);
  const items=parseFeed(await r.text());if(!items.length)return;
  const baseline=await env.DB.prepare("SELECT setting_value FROM notification_settings WHERE setting_key='rss_baseline_set'").first();
  if(!baseline){
    const stmts=[];
    for(const item of items)stmts.push(env.DB.prepare("INSERT OR IGNORE INTO notification_events (event_key,event_type,title,url,summary,source_guid) VALUES (?,'episode',?,?,?,?)").bind("episode:"+await digest(item.guid),item.title,item.url||new URL("/#episodes",env.PUBLIC_SITE_URL).toString(),item.summary,item.guid));
    stmts.push(env.DB.prepare("INSERT INTO notification_settings (setting_key,setting_value) VALUES ('rss_baseline_set','1')"));await env.DB.batch(stmts);return;
  }
  for(const item of items.reverse()) await publishEvent(env,{key:"episode:"+await digest(item.guid),type:"episode",title:item.title,url:item.url||new URL("/#episodes",env.PUBLIC_SITE_URL).toString(),summary:item.summary,guid:item.guid});
}
async function handleSubscribe(request,env){
  const d=await request.json().catch(()=>null);
  if(!d||typeof d.email!=="string"||d.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))return json({error:"Enter a valid email address."},400);
  if(!env.RESEND_API_KEY||!env.NOTIFY_FROM||!env.NOTIFICATION_WORKER_URL)return json({error:"Email signup is not configured yet."},503);
  const episodes=d.episodes===false?0:1,articles=d.articles===false?0:1;if(!episodes&&!articles)return json({error:"Choose at least one update type."},400);
  const email=d.email.trim().toLowerCase();
  const existing=await env.DB.prepare("SELECT id FROM notification_subscribers WHERE email=?").bind(email).first();
  const id=existing?.id||crypto.randomUUID();
  const confirm=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digest(confirm),unsub=await makeToken(env,id);
  await env.DB.prepare("INSERT INTO notification_subscribers (id,email,status,wants_episodes,wants_articles,confirm_token_hash,unsubscribe_token_hash) VALUES (?,?,'pending',?,?,?,?) ON CONFLICT(email) DO UPDATE SET status='pending',wants_episodes=excluded.wants_episodes,wants_articles=excluded.wants_articles,confirm_token_hash=excluded.confirm_token_hash,unsubscribe_token_hash=excluded.unsubscribe_token_hash")
    .bind(id,email,episodes,articles,hash,await digest(unsub)).run();
  const u=new URL("/api/notifications/confirm",env.NOTIFICATION_WORKER_URL);u.searchParams.set("token",confirm);
  const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json"},body:JSON.stringify({from:env.NOTIFY_FROM,to:[email],subject:"Confirm your Tre Flip Podcast updates",html:"<p>Confirm your email updates:</p><p><a href=\""+escapeHtml(u.toString())+"\">Confirm subscription</a></p>",text:"Confirm your subscription: "+u})});
  if(!r.ok)return json({error:"Confirmation email could not be sent. Please try again later."},503);
  return json({message:"Check your inbox to confirm your subscription."});
}
async function handlePushSubscribe(request,env){
  const d=await request.json().catch(()=>null),s=d?.subscription;
  if(!s||typeof s.endpoint!=="string"||!s.endpoint.startsWith("https://")||typeof s.keys?.p256dh!=="string"||typeof s.keys?.auth!=="string")return json({error:"Invalid browser subscription."},400);
  if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY||!env.VAPID_SUBJECT)return json({error:"Browser notifications are not configured yet."},503);
  const episodes=d.episodes===false?0:1,articles=d.articles===false?0:1;if(!episodes&&!articles)return json({error:"Choose at least one update type."},400);
  const id=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO notification_push_subscriptions (id,subscriber_id,endpoint,p256dh,auth_secret,wants_episodes,wants_articles) VALUES (?,NULL,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,wants_episodes=excluded.wants_episodes,wants_articles=excluded.wants_articles")
    .bind(id,s.endpoint,s.keys.p256dh,s.keys.auth,episodes,articles).run();
  return json({message:"Browser notifications are enabled."});
}
async function handleConfirm(request,env){
  const token=new URL(request.url).searchParams.get("token")||"";if(!token||token.length>200)return plain("Invalid confirmation link.",400);
  const r=await env.DB.prepare("UPDATE notification_subscribers SET status='active',confirmed_at=CURRENT_TIMESTAMP,confirm_token_hash=NULL WHERE confirm_token_hash=? AND status='pending'").bind(await digest(token)).run();
  return r.meta?.changes?plain("You're subscribed. You can close this page."):plain("This link is invalid or has already been used.",400);
}
async function handleUnsubscribe(request,env){
  const u=new URL(request.url),id=u.searchParams.get("id")||"",token=u.searchParams.get("token")||"";
  if(!id||!token||id.length>80)return plain("Invalid unsubscribe link.",400);
  const expected=await makeToken(env,id);let mismatch=token.length^expected.length;
  for(let i=0;i<Math.max(token.length,expected.length);i++)mismatch|=(token.charCodeAt(i)||0)^(expected.charCodeAt(i)||0);
  if(mismatch)return plain("Invalid unsubscribe link.",400);
  const r=await env.DB.prepare("UPDATE notification_subscribers SET status='unsubscribed',unsubscribed_at=CURRENT_TIMESTAMP WHERE id=? AND unsubscribe_token_hash=?").bind(id,await digest(token)).run();
  return r.meta?.changes?plain("You have been unsubscribed."):plain("Invalid unsubscribe link.",400);
}
async function handlePublish(request,env){
  if(!env.NOTIFY_ADMIN_TOKEN||(request.headers.get("authorization")||"")!=="Bearer "+env.NOTIFY_ADMIN_TOKEN)return json({error:"Unauthorized."},401);
  const d=await request.json().catch(()=>null);if(!d||!["article","episode"].includes(d.type)||typeof d.title!=="string"||!d.title.trim()||typeof d.url!=="string")return json({error:"Provide type, title, and URL."},400);
  let site,target;try{site=new URL(env.PUBLIC_SITE_URL);target=new URL(d.url);}catch{return json({error:"Invalid site or target URL configuration."},500);}
  if(target.protocol!=="https:"||target.origin!==site.origin)return json({error:"Published links must point to this website over HTTPS."},400);
  const event={key:d.type+":manual:"+await digest(target.toString()),type:d.type,title:d.title.trim().slice(0,180),url:target.toString(),summary:String(d.summary||"").slice(0,500)};
  const created=await publishEvent(env,event);return json({accepted:true,duplicate:!created});
}
async function route(request,env){
  const u=new URL(request.url);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders(request,env)});
  if(request.method==="GET"&&u.pathname==="/health")return json({ok:true,service:"tre-flip-notifications"});
  if(request.method==="GET"&&u.pathname==="/api/notifications/push-config")return json({publicKey:env.VAPID_PUBLIC_KEY||null});
  if(request.method==="POST"&&u.pathname==="/api/notifications/subscribe")return handleSubscribe(request,env);
  if(request.method==="POST"&&u.pathname==="/api/notifications/push-subscribe")return handlePushSubscribe(request,env);
  if(request.method==="POST"&&u.pathname==="/api/notifications/push-unsubscribe"){
    const d=await request.json().catch(()=>null);if(typeof d?.endpoint!=="string")return json({error:"Invalid endpoint."},400);
    await env.DB.prepare("DELETE FROM notification_push_subscriptions WHERE endpoint=?").bind(d.endpoint).run();return json({message:"Browser notifications disabled."});
  }
  if(request.method==="GET"&&u.pathname==="/api/notifications/confirm")return handleConfirm(request,env);
  if(request.method==="GET"&&u.pathname==="/api/notifications/unsubscribe")return handleUnsubscribe(request,env);
  if(request.method==="POST"&&u.pathname==="/api/notifications/publish")return handlePublish(request,env);
  return plain("Not found.",404);
}
export default {
 async fetch(request,env){const origin=request.headers.get("origin");const allowed=env.PUBLIC_SITE_URL?new URL(env.PUBLIC_SITE_URL).origin:"";const previewAllowed=origin==="https://feature-notifications-founda.tre-flip-podcast.pages.dev";if(origin&&origin!==allowed&&!previewAllowed)return withCors(json({error:"Origin not allowed."},403),request,env);return withCors(await route(request,env),request,env);},
 async scheduled(controller,env,ctx){ctx.waitUntil(pollFeed(env));}
};