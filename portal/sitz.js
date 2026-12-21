// Eigener flüchtiger Schlüssel pro Fernverbindung. Web Crypto und PyCA nutzen
// P-256, HKDF-SHA-256 und pro Richtung einen AES-256-GCM-Schlüssel.
const b64=arr=>{
  const view=new Uint8Array(arr);
  let s='';
  for(let i=0;i<view.length;i+=16384)s+=String.fromCharCode(...view.subarray(i,i+16384));
  return btoa(s);
};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const utf=new TextEncoder();
const iv=n=>{
  if(n>2**32)throw Error();
  const v=new Uint8Array(12);
  new DataView(v.buffer).setBigUint64(4,BigInt(n),false);
  return v;
};

export async function seat(session,link,uid,station){
  const api=crypto.subtle;
  const group={name:'ECDH',namedCurve:'P-256'};
  if(typeof station!=='string'||station.length!==88)throw Error();
  const server=await api.importKey('raw',bytes(station),group,false,[]);
  const key=await api.generateKey(group,false,['deriveBits']);
  const client=b64(await api.exportKey('raw',key.publicKey));
  const shared=await api.deriveBits({name:'ECDH',public:server},key.privateKey,256);
  const basis=await api.importKey('raw',shared,'HKDF',false,['deriveBits']);
  const binding=utf.encode(`spielwerk-seat-v1.${session}.${link}.${uid}`);
  const material=await api.deriveBits({name:'HKDF',hash:'SHA-256',salt:utf.encode(link),info:binding},basis,512);
  const up=await api.importKey('raw',material.slice(0,32),'AES-GCM',false,['encrypt']);
  const down=await api.importKey('raw',material.slice(32),'AES-GCM',false,['decrypt']);
  let sent=0,received=0;
  const params=n=>({name:'AES-GCM',iv:iv(n),additionalData:binding,tagLength:128});
  return {client,
    async seal(obj){return b64(await api.encrypt(params(++sent),up,utf.encode(JSON.stringify(obj))))},
    async open(str){
      const raw=await api.decrypt(params(++received),down,bytes(str));
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    }};
}
