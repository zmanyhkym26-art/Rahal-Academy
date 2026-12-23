import {validate} from './events.mjs';

const name = 'rahal.p2.synthetic.journal';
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
  return Object.freeze({
    close: () => db.close(),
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
      return transaction(db, 'readwrite', (store, read, done) => {
        const meta = store('meta');
        const source = meta.get('source');
        const counter = meta.get(c.profileId);
        // IDB dispatches the two earlier reads before the position lookup.
        position(store, read, scope(c), prior => {
          checkTransition(event, prior?.event);
          const sourceId = source.result;
          if (!sourceId) throw new Error('MISSING_SOURCE');
          const localSeq = (counter.result ?? 0) + 1;
          if (!Number.isSafeInteger(localSeq) || localSeq < 1) throw new Error('INVALID_SEQUENCE');
          const row = {event, sourceId, localSeq, delivery:'local_only', summary:'dirty'};
          store('events').add(row);
          store('positions').put(event.eventId, scope(c));
          meta.put(localSeq, c.profileId);
          done(row);
        });
      });
    }
  });
}
