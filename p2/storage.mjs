import {validate, skillKey} from './events.mjs';

const name = 'rahal.p2.synthetic.groupA';
const stores = ['events', 'positions', 'meta'];
const scope = c => [c.profileId, c.subject, c.track];

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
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

// Events are already schema checked. Normalize field order, never choice order.
function canonical(value) {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v);
}

function checkTransition(event, prior) {
  if (event.type === 'presented') {
    if (prior && prior.type !== 'answered') throw new Error('OPEN_ATTEMPT');
    return;
  }
  if (!prior || prior.type === 'answered' || prior.eventId !== event.previous ||
      prior.attemptId !== event.attemptId || prior.presentationId !== event.presentationId ||
      Object.keys(prior.context).some(k => indexedDB.cmp(prior.context[k], event.context[k]) !== 0) ||
      (event.type === 'hinted' && prior.type !== 'presented') ||
      (event.type === 'answered' && event.support !== Number(prior.type === 'hinted'))) {
    throw new Error('INVALID_TRANSITION');
  }
}

function position(store, read, key, done) {
  read(store('positions').get(key), id => {
    if (id === undefined) return done(null);
    read(store('events').get(id), row => {
      const event = validate(row.event);
      if (indexedDB.cmp(scope(event.context), key) !== 0) throw new Error('INVALID_SCOPE');
      done(row);
    });
  });
}

export async function openJournal() {
  const db = await open();
  const token = crypto.randomUUID();
  const epochs = new Map();
  const ownerKey = id => ['writer',id];
  return Object.freeze({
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
      return transaction(db, 'readonly', (store, read, done) => {
        position(store, read, scope(context), done);
      });
    },
    history(context) {
      const key = scope(context);
      const range = IDBKeyRange.bound([key[0], 1], [key[0], Number.MAX_SAFE_INTEGER]);
      return transaction(db, 'readonly', (store, read, done) => {
        read(store('events').index('sequence').getAll(range), rows => {
          done(rows.filter(row => indexedDB.cmp(scope(validate(row.event).context), key) === 0));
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
        const awarded = meta.get(rewardKey);
        const source = meta.get('source');
        const counter = meta.get(c.profileId);
        const taken = events.index('opportunity').get([...opportunity,event.type]);
        position(store, read, scope(c), prior => {
          if (duplicate.result) {
            if (canonical(duplicate.result.event) !== canonical(event)) throw new Error('EVENT_CONFLICT');
            return done(duplicate.result);
          }
          if (owner.result) {
            if (owner.result.token !== token || owner.result.generation !== requested) throw new Error('NOT_OWNER');
          } else {
            if (counter.result !== undefined) throw new Error('MISSING_OWNER');
            meta.add({token,generation:1},ownerKey(c.profileId));
          }
          if (taken.result) throw new Error('OPPORTUNITY_TAKEN');
          checkTransition(event, prior?.event);
          const priorAttempt = previous?.result?.event.attemptId ?? null;
          if (previous && (!priorAttempt || previous.result.event.context.subject !== c.subject ||
              previous.result.event.context.track !== c.track)) throw new Error('INVALID_TURN');
          const reward = event.type === 'answered' && event.score === 1 && event.support === 0 && !awarded.result;
          if (reward) meta.add(event.eventId,rewardKey);
          const sourceId = source.result;
          if (!sourceId) throw new Error('MISSING_SOURCE');
          const localSeq = (counter.result ?? 0) + 1;
          if (!Number.isSafeInteger(localSeq) || localSeq < 1) throw new Error('INVALID_SEQUENCE');
          const row = {event, sourceId, localSeq, priorAttempt, reward, delivery:'local_only', summary:'dirty'};
          store('events').add(row);
          store('positions').put(event.eventId, scope(c));
          meta.put(localSeq, c.profileId);
          done(row);
        });
      });
    }
  });
}
