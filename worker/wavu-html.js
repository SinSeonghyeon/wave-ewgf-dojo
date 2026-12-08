const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' '};
export function decodeWavuText(value) {
  return value.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_,raw)=>{
    const code = raw.toLowerCase();
    if (code[0]!=='#') return entities[code];
    const n = code[1]==='x' ? parseInt(code.slice(2),16) : Number(code.slice(1));
    return n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : '�';
  }).trim();
}

// Wavu asked this isolate to slow down (429/503). Until then every /players route answers 503 busy without fetching.
let busyUntil = 0;
export function resetWavuBusy() { busyUntil = 0; } // tests only
export const busyResponse = () => Response.json({error:'busy'},{status:503});

// Names this site to Wavu's operator so traffic can be traced and a limit raised or asked about. Public URL only, no email.
export const WAVU_USER_AGENT = 'mishima-dojo-board (+https://mishimaryu.com/)';

// fetch() for every Wavu request. Throws 'busy' instead of fetching while backed off and when Wavu answers 429 or 503.
// Retry-After in seconds sets the pause (capped at 10 minutes); a missing or date-form value waits one minute.
export async function fetchWavu(url,init,now) {
  if (now<busyUntil) throw new Error('busy');
  const response = await fetch(url,{...init,headers:{...init?.headers,'user-agent':WAVU_USER_AGENT}});
  if (response.status===429 || response.status===503) {
    const wait = (response.headers.get('retry-after')||'').trim();
    busyUntil = Math.max(busyUntil, now+Math.min(/^\d+$/.test(wait) ? Number(wait) : 60, 600)*1000);
    throw new Error('busy');
  }
  return response;
}

// Read an HTML body of at most maxBytes → {text,complete}. With `partial`, an oversized page yields its first maxBytes
// (complete:false) instead of failing; the caller decides whether that prefix is usable.
export async function readWavuHTML(response,maxBytes,partial=false) {
  if (!response.ok || !/^text\/html\b/i.test(response.headers.get('content-type')||'') ||
      !response.body || (!partial && Number(response.headers.get('content-length'))>maxBytes)) throw new Error('upstream');
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let bytes=0, text='';
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) return {text:text+decoder.decode(),complete:true};
      if (bytes+value.byteLength>maxBytes) {
        if (!partial) throw new Error('size');
        return {text:text+decoder.decode(value.subarray(0,maxBytes-bytes),{stream:true}),complete:false};
      }
      bytes+=value.byteLength;
      text+=decoder.decode(value,{stream:true});
    }
  } finally { reader.releaseLock(); }
}
