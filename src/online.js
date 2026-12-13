export function makeOnline(update, preferences) {
  const available=/^\/games\/ol-park\/(?:index\.html)?$/.test(location.pathname);
  const el=id=>document.getElementById(id);
  const open=el('online-open'), leave=el('online-leave'), status=el('online-status');
  const invite=el('online-link'), copy=el('online-copy'), feedback=el('online-copy-status');
  let active=false, joining=false, joined=false, connected=false, busy=false, ended=false;
  let id=null, token=null, state=null, error='', socket=null, retry=0, heartbeat=0, delay=500;
  const storageKey=()=> 'oldpark-room:'+id;
  const roomHash=()=>id?'#room='+id:'';
  const endpoint=action=>'/api/coaster/'+id+'/'+action;
  const bothHere=()=>connected && state?.present.every(Boolean);

  function rememberRoom() {
    history.replaceState(null,'',location.pathname+location.search+roomHash());
    if(parent!==window)parent.postMessage({type:'oora:coaster-room',hash:roomHash()},location.origin);
  }
  function display(replay=false) {
    el('online-match').hidden=!active;
    open.hidden=joined || busy || ended;
    open.textContent=joining?'Join match':'Create match';
    leave.textContent=joined?'Leave match':'Back';
    el('online-invite').hidden=!(id && state?.seat===0 && state.stage==='lobby' && !ended);
    if(id)invite.value=location.origin+'/play/ol-park'+roomHash();
    const seat=state?'You’re P'+(state.seat+1)+'. ':'';
    const message=error || (busy?'Opening match…':ended?'This match has ended.':
      joined && !connected?(state?'Reconnecting…':'Connecting to the match…'):
      !joined?(joining?'Join your friend’s match.':'Create a match and share the invite with a friend.'):
      bothHere()?seat+'Your friend is connected.':
      state.regulars[1]===null?'Waiting for a friend to join…':seat+'Waiting for your friend to reconnect…');
    if(status.textContent!==message)status.textContent=message;
    update(replay);
  }
  async function openRoom() {
    if(busy || joined)return;
    if(!id)id=crypto.randomUUID();
    if(!token)token=crypto.randomUUID();
    const room=id, credential=token, action=joining?'join':'create';
    const settings=preferences();
    error='';busy=true;display();
    try {
      const response=await fetch(endpoint(action),{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token:credential,advanced:settings.advanced,regular:settings.regular}),
        signal:AbortSignal.timeout(8000)
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.error);
      if(id!==room || token!==credential)return;
      try { sessionStorage.setItem(storageKey(),token); } catch {}
      joined=true;rememberRoom();connect();
    } catch (failure) {
      if(id===room && token===credential)error=failure.name==='Error' && failure.message?
        failure.message:'Couldn’t open the match. Try again.';
    } finally {
      if(id===room && token===credential){busy=false;display();}
    }
  }
  function disconnect() {
    clearTimeout(retry);retry=0;
    clearInterval(heartbeat);heartbeat=0;
    const previous=socket;socket=null;previous?.close();
    connected=false;
  }
  function connect() {
    if(!joined || ended || socket)return;
    const url=new URL(endpoint('live'),location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const current=socket=new WebSocket(url,['coaster-v1',token]);
    let heard=Date.now();
    heartbeat=setInterval(()=>{
      if(Date.now()-heard>38000){closed(1006);return;}
      if(current.readyState===WebSocket.OPEN)current.send('ping');
    },15000);
    current.onmessage=event=>{
      if(socket!==current)return;
      heard=Date.now();
      if(event.data==='pong')return;
      const data=JSON.parse(event.data);
      if(data.type==='error'){error=data.message;display();return;}
      if(data.type!=='state')return;
      const replay=connected && state?.match===data.match && data.next===state.next+1;
      state=data;connected=true;delay=500;error='';
      if(data.stage==='closed')ended=true;
      display(replay);
    };
    function closed(code) {
      if(socket!==current)return;
      disconnect();
      if(code===4000 || code===4001 || state?.expires<=Date.now()){
        ended=true;
        error=code===4001?'This seat is open in another tab.':'This match has ended.';
      }
      if(!ended){
        retry=setTimeout(connect,delay);
        delay=Math.min(8000,delay*2);
      }
      display();
    }
    current.onclose=event=>closed(event.code);
  }
  function send(type, data={}) {
    if(!connected || ended || socket?.readyState!==WebSocket.OPEN)return false;
    socket.send(JSON.stringify({type,...data}));
    return true;
  }
  function enter(invited=null) {
    if(!available || active)return;
    active=true;joining=invited!==null;id=invited;
    if(id){
      try { token=sessionStorage.getItem(storageKey()); } catch {}
      if(token)void openRoom();
    }
    display();
  }
  function exit() {
    send('leave');
    if(id){
      try { sessionStorage.removeItem(storageKey()); } catch {}
    }
    disconnect();
    active=joining=joined=busy=ended=false;
    id=token=state=null;delay=500;error='';feedback.textContent='';
    rememberRoom();display();
    el('online').focus({preventScroll:true});
  }
  if(available){
    el('online').hidden=el('online-rules').hidden=false;
    open.onclick=openRoom;leave.onclick=exit;
    copy.onclick=async()=>{
      try { await navigator.clipboard.writeText(invite.value);feedback.textContent='Link copied'; }
      catch { invite.focus();invite.select();feedback.textContent='Copy the selected link.'; }
    };
    invite.onclick=()=>invite.select();
    window.addEventListener('online',()=>{clearTimeout(retry);connect();});
    window.addEventListener('pagehide',disconnect);
    window.addEventListener('pageshow',connect);
  }
  return {
    available,enter,send,bothHere,
    get active(){return active;},
    get state(){return state;},
    get connected(){return connected && !ended;},
    get ended(){return ended;},
    get locked(){return joining || joined || busy;},
    get error(){return error;},
    init(){const match=/^#room=([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})$/.exec(location.hash);if(match)enter(match[1]);}
  };
}
