import {validate, skillKey} from './events.mjs';
import {advance,reader,canonical,scope,isId,equal,retryLink} from './replay.mjs';
import {encode,verifiedBackup,MAX_EVENTS,MAX_PROFILES,PAGE} from './backup.mjs';

const name = 'rahal.p2.synthetic.groupA';
const stores = ['events', 'positions', 'meta'];


function open(space) {
  return new Promise((resolve, reject) => {
    if (space !== undefined && !isId(space)) throw Error('INVALID_SPACE');
    const request = indexedDB.open(space === undefined ? name : name+'.'+space, 1);
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(new Error('STORAGE_BLOCKED')); };
    request.onupgradeneeded = () => {
      if (blocked) return request.transaction.abort();
      const db = request.result;
      const events = db.createObjectStore('events', {keyPath: 'event.eventId'});
      events.createIndex('sequence', ['event.context.profileId', 'localSeq'], {unique:true});
      events.createIndex('opportunity', ['event.context.profileId','event.context.planId',
        'event.context.slot','event.context.turn','event.type'], {unique:true});
      events.createIndex('presentation', ['event.presentationId','event.type'], {unique:true});
      events.createIndex('attempt', ['event.attemptId', 'event.type'], {unique:true});
      db.createObjectStore('positions');
      db.createObjectStore('meta').add(crypto.randomUUID(), 'source');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Schedule only IDB requests inside a transaction. A request success is not a receipt.
function transaction(db, mode, schedule) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode, {durability:'strict'});
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new DOMException('Not saved', 'AbortError'));
    function guard(fn) {
      return () => {
        try { fn(); }
        catch (error) {
          // An earlier listener may already have aborted this request's transaction.
          // Only report our own error if we initiated the abort; never mask a prior cut.
          try { tx.abort(); failure = error; } catch (abortError) {
            if (abortError.name !== 'InvalidStateError') reject(abortError);
          }
        }
      };
    }
    const store = key => tx.objectStore(key);
    function read(request, fn) {
      request.onsuccess = guard(() => fn(request.result));
    }
    guard(() => schedule(store, read, value => { result = value; }))();
  });
}

// Verify one profile in the same consistent transaction as the operation.
function inspected(store,read,id,finish,{checkpoint,repair=false,onRow}={}) {
  if (!isId(id)) throw Error('INVALID_PROFILE');
  const meta = store('meta'), positions = store('positions');
  const head = meta.get(id), saved = meta.get(['summary',id]);
  const range = IDBKeyRange.bound([id],[id,[]]);
  const keys = positions.getAllKeys(range), pointers = positions.getAll(range);
  const rewardRange = IDBKeyRange.bound(['reward',id],['reward',id,[]]);
  const rewards = meta.getAllKeys(rewardRange), references = meta.getAll(rewardRange);
  const sequence=store('events').index('sequence'), verifier=reader(id,checkpoint);
  let count=0, awarded;
  function page(rows) {
    awarded ??= new Map(rewards.result.map((k,i)=>[canonical(k),references.result[i]]));
    for(const row of rows) {
      const r=verifier.accept(row);
      if(r.reward) {
        const key=canonical(['reward',...skillKey(r.event.context),1]);
        if(awarded.get(key)!==r.event.eventId) throw Error('REWARD_MISMATCH');
        awarded.delete(key);
      }
      onRow?.(r,count);
      count++;
    }
    if(rows.length===PAGE) return read(sequence.getAll(IDBKeyRange.bound([id,count],[id,[]],true),PAGE),page);
    if (!!count !== !!head.result) throw Error('MISSING_HISTORY');
    const state=verifier.finish(head.result);
    if(awarded.size) throw Error('REWARD_MISMATCH');
    const expected = Object.values(state.positions);
    const actual = new Map(keys.result.map((key,i)=>[canonical(key),pointers.result[i]]));
    if (actual.size !== expected.length || expected.some(e=>actual.get(canonical(scope(e.context)))!==e.eventId))
      throw Error('CURSOR_MISMATCH');
    if (count && !equal(state,saved.result)) {
      if (!repair) throw Error('SUMMARY_MISMATCH');
      meta.put(state,['summary',id]);
    }
    finish(state,count,saved.result);
  }
  read(sequence.getAll(range,PAGE),page);
}

// The cut is a single transaction, including all profile heads. No hashing awaits here.
function snapshot(store,read,done,compare,mismatch,archive) {
  const size = store('events').count();
  const pointers = store('positions').count();
  const source = store('meta').get('source');
  read(store('meta').getAllKeys(), keys => {
    if (!isId(source.result)) throw Error('MISSING_SOURCE');
    const profiles = keys.filter(isId);
    if (!profiles.length) {
      if (keys.length!==1 || size.result || pointers.result) throw Error('INCOMPLETE_TARGET');
      return done([]);
    }
    if (profiles.length>MAX_PROFILES || size.result>(archive?.limit??MAX_EVENTS)) throw Error('EXPORT_LIMIT');
    if(compare && profiles.length!==compare.length) throw Error(mismatch);
    const entries = [];
    let events=0, positions=0, index=0;
    function next() {
      const id=profiles[index], expected=compare?.[index], rows=[];
      inspected(store,read,id,(state,count)=>{
        if(expected && (expected.rows.length!==count || !equal(expected.state,state))) throw Error(mismatch);
        events += count;
        positions += Object.keys(state.positions).length;
        if(archive) {
          if(rows.length) archive.writer.add(canonical(rows));
          entries.push([id,state.head]);
        } else if(!expected) entries.push({state,rows});
        if(++index<profiles.length) return next();
        if (size.result!==events || pointers.result!==positions) throw Error('INCOMPLETE_TARGET');
        done(archive?{heads:entries,count:events}:compare??entries);
      },{
        onRow(row,i) {
          if(archive) {
            rows.push(row);
            if(rows.length===archive.width) {archive.writer.add(canonical(rows));rows.length=0;}
          } else if(!expected) rows.push(row);
          else if(!equal(expected.rows[i],row)) throw Error(mismatch);
        }
      });
    }
    next();
  });
}

// Schedule the next batch from an IDB success callback, never across a timer or await.
function insertPages(store,read,entries,finish) {
  let index=0, offset=0;
  const meta=store('meta'), events=store('events');
  function next() {
    if(index===entries.length) return finish();
    const {state,rows}=entries[index];
    if(offset===0) {
      const id=state.profileId;
      meta.add(state.head,id);
      meta.add(state,['summary',id]);
      meta.add({token:crypto.randomUUID(),generation:1},['writer',id]);
      for(const e of Object.values(state.positions)) store('positions').add(e.eventId,scope(e.context));
    }
    let last;
    const end=Math.min(rows.length,offset+PAGE);
    for(;offset<end;offset++) {
      const row=rows[offset];
      last=events.add(row);
      if(row.reward) last=meta.add(row.event.eventId,['reward',...skillKey(row.event.context),1]);
    }
    if(offset===rows.length) {index++;offset=0;}
    read(last,next);
  }
  next();
}

// Never restore into the primary namespace. Recheck emptiness under the write lock.
export async function restoreBackup(text,space=crypto.randomUUID()) {
  if (!isId(space)) throw Error('INVALID_SPACE');
  const {entries,digest,version}=await verifiedBackup(text);
  const count=entries.reduce((n,x)=>n+x.rows.length,0);
  const db=await open(space);
  try {
    return await transaction(db,'readwrite',(store,read,done)=>{
      const meta=store('meta');
      const marker=meta.get('restored');
      snapshot(store,read,existing=>{
        if (existing.length) {
          if (marker.result!==digest) throw Error('TARGET_NOT_EMPTY');
          return done({space,count,version,repeated:true});
        }
        meta.add(digest,'restored');
        insertPages(store,read,entries,()=>snapshot(store,read,restored=>{
          if(!restored.length) throw Error('RESTORE_MISMATCH');
          done({space,count,version,repeated:false});
        },entries,'RESTORE_MISMATCH'));
      },entries,'TARGET_NOT_EMPTY');
    });
  } finally { db.close(); }
}

export async function openJournal(space) {
  const db = await open(space);
  const token = crypto.randomUUID();
  const epochs = new Map();
  const ownerKey = id => ['writer',id];
  function audit({profileId}, checkpoint, repair=false) {
    return transaction(db,repair?'readwrite':'readonly',(store,read,done)=>{
      const owner = store('meta').get(ownerKey(profileId));
      inspected(store,read,profileId,state=>{
        if (repair && owner.result?.token!==token) throw Error('NOT_OWNER');
        done(state);
      },{checkpoint,repair});
    });
  }
  return Object.freeze({
    async exportParts() {
      const {writer}=await import('./parts.mjs');
      const {WIDTH,MAX_ROWS}=await import('./segments.mjs');
      const output=writer();
      const cut=await transaction(db,'readonly',(store,read,done)=>{
        snapshot(store,read,done,null,null,{writer:output,width:WIDTH,limit:MAX_ROWS});
      });
      if(!cut.count) throw Error('EMPTY_HISTORY');
      return output.finish(cut);
    },
    async exportBackup(version) {
      const entries=await transaction(db,'readonly',snapshot);
      return encode(entries,version);
    },
    audit: (context,checkpoint) => audit(context,checkpoint),
    repair: context => audit(context,undefined,true),
    summary({profileId}) {
      return transaction(db,'readonly',(store,read,done)=>{
        inspected(store,read,profileId,(_,count,saved)=>done(count ? saved : null));
      });
    },
    close: () => db.close(),
    async ownership({profileId}={}) {
      if(!isId(profileId)) throw Error('INVALID_PROFILE');
      return transaction(db,'readonly',(store,read,done) => {
        read(store('meta').get(ownerKey(profileId)), owner => {
          done({generation:owner?.generation ?? 0, writable:!owner || owner.token === token});
        });
      });
    },
    async takeOver({profileId}={},expected) {
      if(!isId(profileId)) throw Error('INVALID_PROFILE');
      // Ownership metadata is only mutable after the whole profile verifies in this transaction.
      const generation = await transaction(db,'readwrite',(store,read,done) => {
        const meta = store('meta');
        inspected(store,read,profileId,()=>{
          read(meta.get(ownerKey(profileId)), owner => {
            if (!owner || owner.generation !== expected || !Number.isSafeInteger(expected+1))
              throw new Error('STALE_GENERATION');
            meta.put({token,generation:expected+1},ownerKey(profileId));
            done(expected+1);
          });
        });
      });
      epochs.set(profileId,generation);
      return generation;
    },
    scopes() {
      return transaction(db, 'readonly', (store, read, done) => {
        read(store('positions').getAllKeys(), keys => {
          done(keys.map(([profileId,subject,track]) => ({profileId,subject,track})));
        });
      });
    },
    resume(context) {
      const key = scope(context);
      return transaction(db, 'readonly', (store, read, done) => {
        let last=null;
        inspected(store,read,key[0],()=>done(last),{
          onRow(row) { if(equal(scope(row.event.context),key)) last=row; }
        });
      });
    },
    history(context) {
      const key = scope(context);
      return transaction(db, 'readonly', (store, read, done) => {
        const rows=[];
        inspected(store,read,key[0],()=>done(rows),{
          onRow(row) { if(equal(scope(row.event.context),key)) rows.push(row); }
        });
      });
    },
    async append(input) {
      const event = validate(input);
      if(event.schema!==1) throw Error('USE_SEGMENTS');
      const {context:c} = event;
      const requested = epochs.get(c.profileId) ?? 1;
      return transaction(db, 'readwrite', (store, read, done) => {
        const meta = store('meta');
        const events = store('events');
        const duplicate = events.get(event.eventId);
        const owner = meta.get(ownerKey(c.profileId));
        const opportunity = [c.profileId,c.planId,c.slot,c.turn];
        const previous = c.turn > 1 && event.type === 'presented'
          ? events.index('opportunity').get([c.profileId,c.planId,c.slot,c.turn-1,'answered']) : null;
        const rewardKey = ['reward', ...skillKey(c), 1];

        const source = meta.get('source');
        const counter = meta.get(c.profileId);
        const taken = events.index('opportunity').get([...opportunity,event.type]);
        inspected(store,read,c.profileId,state => {
          if (duplicate.result) {
            if (!equal(duplicate.result.event,event)) throw new Error('EVENT_CONFLICT');
            return done(duplicate.result);
          }
          if (owner.result) {
            if (owner.result.token !== token || owner.result.generation !== requested) throw new Error('NOT_OWNER');
          } else {
            if (counter.result !== undefined) throw new Error('MISSING_OWNER');
            meta.add({token,generation:1},ownerKey(c.profileId));
          }
          if (taken.result) throw new Error('OPPORTUNITY_TAKEN');

          const priorAttempt = previous ? retryLink(c,previous.result?.event) : null;

          const row = advance(state,event,source.result,priorAttempt);
          if (row.reward) meta.add(event.eventId,rewardKey);
          store('events').add(row);
          store('positions').put(event.eventId, scope(c));
          meta.put(state.head,c.profileId);
          meta.put(state,['summary',c.profileId]);
          done(row);
        });
      });
    }
  });
}
