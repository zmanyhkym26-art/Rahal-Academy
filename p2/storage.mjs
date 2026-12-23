import {validate, skillKey} from './events.mjs';
import {advance,empty,rebuild,canonical,scope,isId,equal} from './replay.mjs';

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
        catch (error) { failure = error; tx.abort(); }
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
function inspected(store,read,id,finish,{checkpoint,repair=false}={}) {
  if (!isId(id)) throw Error('INVALID_PROFILE');
  const meta = store('meta'), positions = store('positions');
  const head = meta.get(id), saved = meta.get(['summary',id]);
  const range = IDBKeyRange.bound([id],[id,[]]);
  const keys = positions.getAllKeys(range), pointers = positions.getAll(range);
  const rewardRange = IDBKeyRange.bound(['reward',id],['reward',id,[]]);
  const rewards = meta.getAllKeys(rewardRange), references = meta.getAll(rewardRange);
  read(store('events').index('sequence').getAll(range),rows => {
    if (!!rows.length !== !!head.result) throw Error('MISSING_HISTORY');
    const state = rows.length ? rebuild(rows,head.result,checkpoint) : empty(id);
    const awarded = new Map(rewards.result.map((k,i)=>[canonical(k),references.result[i]]));
    const earned = rows.filter(r=>r.reward);
    if (earned.length !== awarded.size || earned.some(r=>
      awarded.get(canonical(['reward',...skillKey(r.event.context),1])) !== r.event.eventId))
      throw Error('REWARD_MISMATCH');
    const expected = Object.values(state.positions);
    const actual = new Map(keys.result.map((key,i)=>[canonical(key),pointers.result[i]]));
    if (actual.size !== expected.length || expected.some(e=>actual.get(canonical(scope(e.context)))!==e.eventId))
      throw Error('CURSOR_MISMATCH');
    if (rows.length && !equal(state,saved.result)) {
      if (!repair) throw Error('SUMMARY_MISMATCH');
      meta.put(state,['summary',id]);
    }
    finish(state,rows,saved.result);
  });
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
    audit: (context,checkpoint) => audit(context,checkpoint),
    repair: context => audit(context,undefined,true),
    summary({profileId}) {
      return transaction(db,'readonly',(store,read,done)=>{
        inspected(store,read,profileId,(_,rows,saved)=>done(rows.length ? saved : null));
      });
    },
    close: () => db.close(),
    ownership({profileId}) {
      return transaction(db,'readonly',(store,read,done) => {
        read(store('meta').get(ownerKey(profileId)), owner => {
          done({generation:owner?.generation ?? 0, writable:!owner || owner.token === token});
        });
      });
    },
    async takeOver({profileId},expected) {
      const generation = await transaction(db,'readwrite',(store,read,done) => {
        const meta = store('meta');
        read(meta.get(ownerKey(profileId)), owner => {
          if (!owner || owner.generation !== expected || !Number.isSafeInteger(expected+1))
            throw new Error('STALE_GENERATION');
          meta.put({token,generation:expected+1},ownerKey(profileId));
          done(expected+1);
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
        inspected(store,read,key[0],(state,rows)=>{
          const last = state.positions[canonical(key)];
          const row = rows.find(r=>r.event.eventId===last?.eventId);
          done(row ? {...row,event:last} : null);
        });
      });
    },
    history(context) {
      const key = scope(context);
      return transaction(db, 'readonly', (store, read, done) => {
        inspected(store,read,key[0],(_,rows)=>{
          done(rows.filter(row => equal(scope(row.event.context),key)).map(r=>({...r,event:validate(r.event)})));
        });
      });
    },
    async append(input) {
      const event = validate(input);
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

          const priorAttempt = previous?.result?.event.attemptId ?? null;
          if (previous && (!priorAttempt || previous.result.event.context.subject !== c.subject ||
              previous.result.event.context.track !== c.track)) throw new Error('INVALID_TURN');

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
