// Known shortcut attempts per level. Each must NOT win. Add one for every new level and
// for every loophole a player reports (docs/DECISIONS.md, "Loopholes and findability").
import type { AnyPart, Goal } from '../src/sim/types';

export interface Shortcut {
  level: string;
  why: string;
  placed: AnyPart[];
  /** Proof the attempt is a near miss: with this relaxed goal the same placement wins. */
  control?: Goal;
}

export const SHORTCUTS: Shortcut[] = [
  { level: '03-fire', why: 'the rubber ball lands in the basket but only the cannonball counts',
    placed: [{ id: 's1', type: 'ramp', x: 440, y: 300, a: -15, len: 280 }], control: { kinds: ['ball'] } },
  { level: '07-chain-reaction', why: 'the blue starter ball bounced into the basket does not count',
    placed: [{ id: 's1', type: 'trampoline', x: 440, y: 320, a: 30 }], control: { kinds: ['ball'] } },
  { level: '07-chain-reaction', why: 'the blue starter ball rolled into the basket does not count',
    placed: [{ id: 's1', type: 'ramp', x: 380, y: 100, a: 15, len: 200 }], control: { kinds: ['ball'] } },
  { level: '05-pendulum', why: 'a loose bowling ball with no rope', placed: [{ id: 's1', type: 'nail', x: 380, y: 240 }, { id: 's2', type: 'bowling', x: 220, y: 240 }] },
  { level: '06-seesaw', why: 'the seesaw under the red ball only', placed: [{ id: 's1', type: 'seesaw', x: 640, y: 420, a: 0 }] },
  { level: '04-winning-punch', why: 'the glove with nothing landing on its plate', placed: [{ id: 's1', type: 'glove', x: 290, y: 330, a: -15 }] },
  { level: '09-balloon', why: 'a balloon not tied to the ball', placed: [{ id: 's1', type: 'balloon', x: 420, y: 400 }] },
  { level: '11-cut', why: 'the ramp without scissors (rope must be cut)', placed: [{ id: 's2', type: 'ramp', x: 500, y: 160, a: 15, len: 120 }] },
  { level: '11-cut', why: 'scissors with nothing to trigger them', placed: [{ id: 's1', type: 'scissors', x: 600, y: 220, a: 0 }] },
  { level: '12-power', why: 'direct outlet-to-fan cable (longer than CABLE_MAX)', placed: [{ id: 's2', type: 'cable', a: 'o', b: 'f' }] },
  { level: '12-power', why: 'switch wired in but never toggled', placed: [
    { id: 's1', type: 'switch', x: 150, y: 400 }, { id: 's2', type: 'cable', a: 'o', b: 's1' }, { id: 's3', type: 'cable', a: 's1', b: 'f' }] },
  { level: '13-windmill', why: 'belt straight from the fan to the conveyor (fans are not rotation sources)', placed: [{ id: 's2', type: 'belt', a: 'f', b: 'cv' }] },
  { level: '13-windmill', why: 'windmill without a belt', placed: [{ id: 's1', type: 'windmill', x: 240, y: 180 }] },
  { level: '14-gears', why: 'two gears cannot bridge the gap', placed: [{ id: 's1', type: 'gear', x: 315, y: 300 }, { id: 's2', type: 'gear', x: 365, y: 300 }] },
  { level: '14-gears', why: 'four gears: wrong parity drives the conveyor backwards', placed: [
    { id: 's1', type: 'gear', x: 310, y: 300 }, { id: 's2', type: 'gear', x: 345, y: 335 }, { id: 's3', type: 'gear', x: 390, y: 300 }, { id: 's4', type: 'gear', x: 425, y: 335 }] },
  { level: '15-light-beam', why: 'lens aimed straight into the wall', placed: [{ id: 's1', type: 'magnifier', x: 230, y: 230, a: 0 }] },
];
