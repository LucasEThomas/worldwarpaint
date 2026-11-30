import '../../app_server/public/styles.css';
import * as PaintSim from '../../shared/sim/index.js';
import './game.js';

// The shared match sim is in this bundle so a campaign can run it locally
// without a second copy of the rules. Multiplayer still drives it on the server.
window.PaintSim = PaintSim;
