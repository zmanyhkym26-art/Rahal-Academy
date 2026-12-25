// v3. A checked index and independently bounded, ordered blocks. No decompression.
import {digest,MAX_PROFILES} from './backup.mjs';
import {canonical,isId} from './replay.mjs';
import {installPages,MAX_ROWS,PAGE_BYTES,WIDTH} from './segments.mjs';
const MB=1024*1024, INDEX_LIMIT=256*1024, MAX_PARTS=256, TOTAL_LIMIT=192*MB;
const magic='RAHAL03:', hashPattern=/^[0-9a-f]{64}$/;
function check(ok) { if(!ok) throw Error('INVALID_ARCHIVE'); }
async function hash(part) {
  const sum=await crypto.subtle.digest('SHA-256',await part.arrayBuffer());
  return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
}
function safeIndex(text) {
  check(typeof text==='string' && text.length<=INDEX_LIMIT && !/[^ -~]/.test(text));
  // No string in the manifest needs escaping. Keep hostile nesting out of JSON.parse.
  let depth=0, quoted=false;
  for(const c of text) {
    check(c!=='\\');
    if(c==='"') quoted=!quoted;
    if(quoted) continue;
    if(c==='[' || c==='{') check(++depth<=8);
    if(c===']' || c==='}') check(--depth>=0);
  }
  check(!quoted && depth===0);
  let parsed;
  try { parsed=JSON.parse(text); } catch { check(false); }
  check(parsed && typeof parsed==='object' && !Array.isArray(parsed));
  const {body,seal}=parsed;
  check(body && typeof body==='object' && !Array.isArray(body));
  check(body.format==='rahal-parts' && body.version===3 && typeof seal==='string' && hashPattern.test(seal));
  const {format,version,count,heads,blocks}=body;
  check(canonical({body:{format,version,count,heads,blocks},seal})===text);
  check(Number.isSafeInteger(count)&&count>0&&count<=MAX_ROWS);
  check(Array.isArray(heads)&&heads.length>0&&heads.length<=MAX_PROFILES);
  let total=0, last='';
  for(const h of heads) {
    check(Array.isArray(h)&&h.length===2&&isId(h[0])&&h[0]>last);
    check(h[1] && typeof h[1]==='object' && !Array.isArray(h[1]));
    const {localSeq,seal}=h[1];
    check(canonical(h[1])===canonical({localSeq,seal})&&Number.isSafeInteger(localSeq)&&localSeq>0&&typeof seal==='string'&&/^[0-9a-f]{8}$/.test(seal));
    total+=localSeq; last=h[0];
  }
  check(total===count && Array.isArray(blocks)&&blocks.length>=1&&blocks.length<=MAX_PARTS);
  let bytes=0;
  for(const [i,tuple] of blocks.entries()) {
    check(Array.isArray(tuple)&&tuple.length===3&&tuple[0]===i&&typeof tuple[2]==='string'&&hashPattern.test(tuple[2]));
    check(Number.isSafeInteger(tuple[1])&&tuple[1]>=1&&tuple[1]<=MB);
    bytes+=tuple[1];
  }
  check(bytes<=TOTAL_LIMIT);
  return {body,seal};
}
export function writer() {
  const parts=[];
  let bytes=0, group=[], size=0;
  function flush() {
    if(!size) return;
    check(parts.length<MAX_PARTS);
    parts.push(new Blob(group));group=[];size=0;
  }
  return {
    add(text) {
      check(typeof text==='string'&&text.length<=PAGE_BYTES&&!/[^ -~]/.test(text));
      const line=text+'\n';
      if(size+line.length>MB) flush();
      check((bytes+=line.length)<=TOTAL_LIMIT);
      group.push(line);size+=line.length;
    },
    async finish({count,heads}) {
      flush();
      const blocks=[];
      for(const [i,part] of parts.entries()) blocks.push([i,part.size,await hash(part)]);
      const body={format:'rahal-parts',version:3,count,heads,blocks};
      const index=canonical({body,seal:await digest(body)});
      safeIndex(index);
      return {index,parts};
    }
  };
}
export function container({index,parts}) {
  const {body}=safeIndex(index);
  check(Array.isArray(parts)&&parts.length===body.blocks.length);
  return new Blob([magic,String(index.length).padStart(8,'0'),index,...parts],{type:'application/octet-stream'});
}
const ascii=async blob=>{
  const text=await blob.text();
  check(text.length===blob.size&&!/[^ -~\n]/.test(text));return text;
};
export async function split(blob) {
  check(blob instanceof Blob && blob.size<=TOTAL_LIMIT+INDEX_LIMIT+16);
  const prefix=await ascii(blob.slice(0,16));
  check(prefix.startsWith(magic)&&/^\d{8}$/.test(prefix.slice(8)));
  const n=Number(prefix.slice(8));check(n<=INDEX_LIMIT);
  let offset=16+n;
  const index=await ascii(blob.slice(16,offset)), {body,seal}=safeIndex(index);
  check(await digest(body)===seal);
  const parts=body.blocks.map(([,size])=>{
    const part=blob.slice(offset,offset+size); offset+=size;return part;
  });
  check(offset===blob.size);
  return {index,parts};
}
export async function restoreParts({index,parts},space) {
  const {body,seal}=safeIndex(index);
  check(Array.isArray(parts)&&parts.length===body.blocks.length);
  // Snapshot the immutable Blob handles before the first await. Verify even the last
  // block before creating a staging space; reads are limited to a single block.
  const files=parts.map(p=>{check(p instanceof Blob && p.size<=MB);return p.slice();});
  check(await digest(body)===seal);
  for(const [i,size,expected] of body.blocks) check(files[i].size===size && await hash(files[i])===expected);
  async function *stream() {
    let pages=0;
    const expected=body.heads.reduce((n,[,h])=>n+Math.ceil(h.localSeq/WIDTH),0);
    for(const file of files) {
      const text=await ascii(file);
      check(text.endsWith('\n'));
      for(let i=0;i<text.length;) {
        const end=text.indexOf('\n',i);
        check(end>i && end-i<=PAGE_BYTES && ++pages<=expected);
        yield text.slice(i,end); i=end+1;
      }
    }
    check(pages===expected);
  }
  return installPages(stream(),space,body);
}
