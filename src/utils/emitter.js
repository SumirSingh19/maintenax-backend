import EventEmitter from 'events';

// Singleton event emitter for cross-module communication
// Used to broadcast socket events from services without circular imports
export const appEmitter = new EventEmitter();
appEmitter.setMaxListeners(20);
