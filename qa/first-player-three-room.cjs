'use strict';

// Opt in to the continuous three-room gate without changing the legacy entry point.
const {run}=require('./first-player-rhythm-route.cjs');
const continuation=require('./lib/rhythm-continuous-rooms.cjs');
run({continuation});
