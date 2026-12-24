import {openJournal} from '../p2/storage.mjs';
window.rahPeer = await openJournal();
window.openSecond = async space => (await import('../p2/segments.mjs')).openSegments(space);
