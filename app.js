// app.js: the list of parts. This is the one file to edit when choosing what the piece is made of.
// One line per part. Put // in front of a line to switch that part off; delete the // to switch it back on.
// (To try a combination without editing anything: add ?off=sparks,motes or ?only=credit to the address.)
// How parts work and how to write a new one: parts/README.md
import { createApp } from './core/core.js';
import credit from './parts/credit-line.js';
import sparks from './parts/sparks.js';
import motes from './parts/motes.js';
import orbit from './parts/orbit.js';
import origin from './parts/origin.js';
import walk from './parts/walk.js';
import timeCard from './parts/time-card.js';
import arc from './parts/arc.js';
import arcTimeFixed from './parts/arc-time-fixed.js';
import arcTimeFollow from './parts/arc-time-follow.js';

const app = createApp();

app.use(credit);   // the "Photo: author / licence" line at the bottom left of the page
app.use(sparks);   // the burst of light when a photo is thrown out or pulled back
app.use(motes);    // the dust of light floating in the room
app.use(orbit);    // the orbit of light on the floor under the ring
app.use(origin);   // where the walk starts from: Nara Park, or your real position when you are within 5 km of it
app.use(walk);     // minutes on foot to each place, and the ring put in that order, nearest first (needs origin)
app.use(timeCard); // 「徒歩 約14分」 printed at the bottom of each cover card (needs walk)
app.use(arc);      // the rim of the wheel: a line of light under the ring, lit for as long as the walk is (needs walk)
// The walk's number, shown at the arc. Two ways of doing it, to compare: use one of them, not both.
// arc-time-fixed is on. arc-time-follow is listed but resting (its own file says off: true); to see it instead,
// add ?on=arc-time-follow&off=arc-time-fixed to the address.
app.use(arcTimeFixed);  // 「徒歩 約14分」 at the foot of the cover in front, counting as the ring turns (needs arc)
app.use(arcTimeFollow); // each place's minutes ride round with the ring; the one in front spells itself out (needs arc)

app.start();
