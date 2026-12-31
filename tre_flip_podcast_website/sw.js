self.addEventListener("push",event=>{
  let data={};
  try{data=event.data?event.data.json():{};}catch(_){data={body:event.data?.text()||""};}
  const title=data.title||"The Tre Flip Podcast";
  const options={body:data.body||"A new update is available.",tag:data.tag||"tre-flip-update",data:{url:data.url||"/"},icon:"/assets/tre-flip-podcast-logo.png",badge:"/assets/tre-flip-podcast-logo.png"};
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(windows=>{
    for(const client of windows){if(client.url===target&&"focus" in client)return client.focus();}
    return clients.openWindow(target);
  }));
});