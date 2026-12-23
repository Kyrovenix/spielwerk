import {faction} from './ui.js?v=25';

// Einzige Datenquelle ist die Sicht dieses Platzes. Keine empfangenen Weltgeräusche,
// keine Positionssuche hinter Wänden und keine Fahrziele im öffentlichen Kanal.
export function stateSound(x,s,prev,change){
  const a=x.sound,me=s.me,old=prev?.me;
  if(change){
    a.score.setPhase(s.phase,x.map.theme);
    x.stride=0;x.nextFoot=0;
    if(s.phase==='talk')a.fx(s.meeting?.body?'report':'call');
    if(s.phase==='vote')a.fx('vote');
    if(s.phase==='result')a.fx(s.verdict?.target?'eject':'skip');
    if(s.phase==='field'&&prev?.phase==='result')a.fx('resume');
    if(s.phase==='end'){
      const side=faction(me.role)?'sab':'crew',winner=s.result.winner;
      a.fx(winner==='abort'?'abort':side+(winner===side?'Win':'Lose'))
    }
    if(s.phase==='field')a.score.setAlert(!!s.alarm);
    return
  }
  if(s.phase==='talk'){
    if(old.charges>me.charges&&me.role==='mediator')a.fx('extend');
    if(s.speech.length>prev.speech.length&&['text','correction'].includes(s.speech.at(-1)?.source))a.fx('chat')
  }
  if(s.phase==='vote'){
    if(s.ballot&&!prev.ballot)a.fx('ballot');
    if(s.left<=5&&prev.left>5&&me.alive&&!s.ballot)a.fx('lastVote')
  }
  if(s.phase!=='field')return;
  if(s.alarm?.key!==prev.alarm?.key){
    a.score.setAlert(!!s.alarm);
    if(s.alarm)a.fx('alarm_'+s.alarm.key);
    else a.fx('restore')
  }
  if(s.alarm?.key==='cooling'&&s.alarm.left<=8&&prev.alarm?.left>8)a.fx('urgent');
  if(me.challenge&&me.challenge.nonce!==old.challenge?.nonce)a.fx('console');
  if(!me.alive&&old.alive)a.fx('cut');
  if(me.tasks.length<old.tasks.length)a.fx('done');
  if(me.attack>old.attack+.5&&!me.duct&&!old.duct)a.fx('hit');
  if(me.skill>old.skill+.5){
    const k={guard:'shield',mask:'cloak',analyst:'scan'}[me.role];
    if(k)a.fx(k)
  }
  const self=s.people.find(p=>p.id===me.id);
  if(self?.shield&&!prev.people.find(p=>p.id===me.id)?.shield)a.fx('shield');
  for(const p of s.people){
    if(!p.hatch||p.hatch.progress>.69)continue;
    const before=prev.people.find(q=>q.id===p.id)?.hatch;
    if(before?.stage===p.hatch.stage&&before.door===p.hatch.door)continue;
    const dx=p.pos[0]-me.pos[0],dy=p.pos[1]-me.pos[1];
    const far=Math.hypot(dx,dy)/Math.max(me.vision,1);
    const own=p.id===me.id;
    a.fx(p.hatch.stage==='in'?'ventIn':'ventOut',{
      pan:own?0:dx/Math.max(me.vision,1)*.63,gain:own?1:.75-.48*Math.min(1,far),
      skip:Math.max(0,p.hatch.progress*.65-.038)
    })
  }
  if(me.duct?.stage==='travel'&&old.duct?.stage!=='travel'){
    a.fx('ventHop',{skip:Math.max(0,1.2-me.duct.wait)})
  }
  const d=Math.hypot(me.pos[0]-old.pos[0],me.pos[1]-old.pos[1]);
  if(!me.alive||me.duct||old.duct||me.station||d>2.2||d<.008){
    x.stride=0;return
  }
  x.stride=(x.stride||0)+d;
  if(x.stride>=1.28&&s.work>=x.nextFoot){
    x.foot=!x.foot;x.nextFoot=s.work+.205;x.stride%=1.28;
    a.fx(({orbit:'deck',frost:'ice',freight:'hold'})[x.map.theme],{pan:x.foot?.087:-.087})
  }
}

const silent=new Set(['volume','ptt','mic','vent','report','call','use','hit','skill','extend','skip','submit','start']);
const opens=new Set(['create','join','rules','audio','guide','mark','role','pause','look','correct','alarm']);
export function uiSound(a,el,key){
  if(el.closest('.instrumentStage'))return;
  if(el.hasAttribute('data-value')||el.hasAttribute('data-vote')||el.hasAttribute('data-fault')||
      silent.has(key)||key?.startsWith('hop-'))return;
  if(el.hasAttribute('data-color'))return a.fx('swatch');
  if(el.hasAttribute('data-trim'))return a.fx('equip');
  if(el.form?.id==='say')return;
  if(opens.has(key))return a.fx('open');
  if(key==='map')return a.fx('map');
  if(key==='close'||key==='no'||key==='leave')return a.fx('close');
  if(key==='fold'||key==='fullscreen')return a.fx('toggle');
  if(key==='copy'||key==='save'||el.type==='submit'&&el.form?.id!=='lobbyEntry')return a.fx('save');
  if(key==='ready')return;
  a.fx('key')
}
