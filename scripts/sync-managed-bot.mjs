// Canonical source is the standalone bunny-bot repository.
import {copyFile} from 'node:fs/promises';
for(const name of ['managed-registry.mjs','engine.mjs'])await copyFile(new URL('../../bunny-bot/src/'+name,import.meta.url),new URL(name,import.meta.url));
console.log('Managed bot registry and engine synchronized');
