// Statistics of one match, counted from the match events. Nothing is estimated: every number
// comes from what happened in the simulation.
//   Schmetterball: a counted touch in the air that sends the ball down into the other half.
//   Block: a touch in the air close to the net, right after the other side played the ball.
//   Ass: a serve that wins the rally without the other side touching the ball.
import { NET_X, TICK_RATE } from './constants.js';

// 800 px of field are 16 m of sand: 1 px per step = 1.5 m/s = 5.4 km/h
export const KMH = 5.4;
export const kmh = (pxPerStep) => Math.round(pxPerStep * KMH);

const side = () => ({ points: 0, hits: 0, smashes: 0, blocks: 0, aces: 0, jumps: 0, serves: 0, servePoints: 0, sideouts: 0, faultsGround: 0, faultsTouches: 0, streak: 0, bestStreak: 0 });

export class MatchStats {
  constructor() {
    this.s = [side(), side()];
    this.rallies = 0;
    this.contacts = 0;
    this.longestRally = 0; // counted touches of the longest rally
    this.longestRallySec = 0;
    this.maxBall = 0; // px per step
    this.ticks = 0;
    this.timeline = []; // [scoreL, scoreR, winner, setNo] after each rally
    this.maxDeficit = [0, 0]; // the largest lead the other side ever had in a set this side won
    this.setLeads = [0, 0];
    this.rallyHits = 0;
    this.lastHit = -1;
    this.serveSide = -1;
    this.receiverTouched = false;
  }

  feed(ev, m) {
    const S = this.s, p = m.p;
    this.ticks = m.s.tick;
    if (p.running && p.valid) {
      const v = Math.hypot(p.ball.vx, p.ball.vy);
      if (v > this.maxBall) this.maxBall = v;
    }
    for (const e of ev) {
      switch (e.t) {
        case 'jump': S[e.side].jumps++; break;
        case 'serve':
          this.rallyHits = 0; this.lastHit = -1; this.serveSide = e.side; this.receiverTouched = false;
          S[e.side].serves++;
          break;
        case 'hit': {
          if (!e.counted) break;
          const st = S[e.side];
          st.hits++; this.contacts++; this.rallyHits++;
          if (e.side !== this.serveSide) this.receiverTouched = true;
          const toward = e.side === 0 ? e.nx > 0.2 : e.nx < -0.2;
          if (e.air && e.ny > 0.15 && toward) st.smashes++;
          if (e.air && this.lastHit === 1 - e.side && Math.abs(e.bx - NET_X) < 95 && e.y < 330) st.blocks++;
          this.lastHit = e.side;
          break;
        }
        case 'point': {
          this.rallies++;
          const w = e.winner, l = e.side;
          if (e.reason === 'ground') S[l].faultsGround++; else S[l].faultsTouches++;
          if (this.rallyHits > this.longestRally) this.longestRally = this.rallyHits;
          const sec = (m.s.tick - e.start) / TICK_RATE;
          if (e.start > 0 && sec > this.longestRallySec) this.longestRallySec = sec;
          if (e.scored) {
            S[w].points++;
            S[w].streak++; S[l].streak = 0;
            if (S[w].streak > S[w].bestStreak) S[w].bestStreak = S[w].streak;
          }
          if (e.server === w) {
            S[w].servePoints++;
            if (!this.receiverTouched && e.reason === 'ground') S[w].aces++;
          } else if (e.sideout || e.nextServer === w) S[w].sideouts++;
          const lead = e.score[l] - e.score[w];
          if (lead > this.setLeads[w]) this.setLeads[w] = lead;
          this.timeline.push([e.score[0], e.score[1], w, m.s.setNo]);
          if (e.setWon) {
            if (this.setLeads[w] > this.maxDeficit[w]) this.maxDeficit[w] = this.setLeads[w];
            this.setLeads = [0, 0];
          }
          this.rallyHits = 0;
          break;
        }
        default: break;
      }
    }
  }

  // The numbers the result screen and the statistics page need.
  summary(m) {
    const st = m.s;
    return {
      ticks: this.ticks,
      seconds: Math.round(this.ticks / TICK_RATE),
      score: [st.score[0], st.score[1]],
      sets: [st.sets[0], st.sets[1]],
      setScores: st.setScores.map((x) => [x[0], x[1]]),
      winner: st.winner,
      rallies: this.rallies,
      contacts: this.contacts,
      longestRally: this.longestRally,
      longestRallySec: Math.round(this.longestRallySec * 10) / 10,
      maxBallKmh: kmh(this.maxBall),
      comeback: [this.maxDeficit[0], this.maxDeficit[1]],
      side: this.s.map((x) => ({ ...x })),
    };
  }
}
