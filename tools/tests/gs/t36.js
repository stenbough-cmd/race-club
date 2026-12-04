/* END TO END: a whole season through the real parser and the real league builder, compared with an independent hand calculation of the rules. */
const fs=require('fs'),vm=require('vm'); const {ctx,tabs}=require('./harness.js'); const T=tabs;
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m);} else console.log('ok  ',m); };
const CAR={A:1695,B:1686}, CLS={A:'1703',B:'1687'}, classOf={1695:'1703',1686:'1687'};
const DRV={101:'A',102:'A',103:'A',104:'A',105:'A',201:'B',202:'B',203:'B'};
const NAME={101:'Ann Alpha',102:'Bob Beta',103:'Cy Gamma',104:'Di Delta',105:'Ed Epsilon',201:'Flo Zeta',202:'Gus Eta',203:'Hal Theta'};
const TABLE={A:[25,18,15,12,10,8,6,4,2,1],B:[20,15,12,10,8]}, POLE=3, FAST=2, CLEAN=5, DROPS=1;
const nowMs=Date.now(), fmtT=ms=>{const d=new Date(ms),p=n=>String(n).padStart(2,'0');return d.getUTCFullYear()+'-'+p(d.getUTCMonth()+1)+'-'+p(d.getUTCDate())+' '+p(d.getUTCHours())+':'+p(d.getUTCMinutes());};
const DAY=864e5;
/* race spec: for each class the SERVER order (what RaceRoom writes) and per driver {s:'F'|'DNF'|'DSQ'|'NS', laps, best, inc} ; qualifying best per driver */
const R=(o)=>o;
const ROUNDS=[
 { n:1, id:'1000001', closes:-5, q:{101:90000,102:90500,103:91000,104:91500,105:92000,201:100000,202:100400,203:100900},
   races:[
    { A:[101,102,103,104,105], B:[201,202,203],
      d:{101:{s:'F',laps:10,best:90500,inc:0},102:{s:'F',laps:10,best:90700,inc:4},103:{s:'F',laps:10,best:90900,inc:0},104:{s:'F',laps:9,best:91400,inc:0},105:{s:'DNF',laps:6,best:91800,inc:0},
         201:{s:'F',laps:8,best:100100,inc:0},202:{s:'F',laps:8,best:100500,inc:0},203:{s:'F',laps:8,best:100800,inc:1}} },
    { A:[102,101,103,105,104], B:[202,201,203],
      d:{101:{s:'F',laps:10,best:90400,inc:0},102:{s:'F',laps:10,best:90450,inc:0},103:{s:'F',laps:10,best:91200,inc:0},105:{s:'F',laps:10,best:91000,inc:0},104:{s:'DNF',laps:4,best:91500,inc:0},
         201:{s:'F',laps:8,best:100300,inc:0},202:{s:'F',laps:8,best:100000,inc:0},203:{s:'F',laps:8,best:100700,inc:0}} } ] },
 { n:2, id:'1000002', closes:-4, q:{101:89900,102:90100,103:90300,104:91000,105:91500,201:99000,202:99500,203:0},
   races:[
    { A:[101,102,103,104,105], B:[201,202,203],
      d:{101:{s:'F',laps:10,best:90000,inc:0},102:{s:'F',laps:10,best:90200,inc:0},103:{s:'F',laps:10,best:90300,inc:0},104:{s:'F',laps:10,best:91000,inc:0},105:{s:'F',laps:3,best:92000,inc:0},
         201:{s:'F',laps:8,best:99100,inc:0},202:{s:'F',laps:8,best:99200,inc:2},203:{s:'NS',laps:0,best:0,inc:0}} },
    { A:[102,103,101,104,105], B:[201,202,203],
      d:{101:{s:'F',laps:10,best:90100,inc:0},102:{s:'DSQ',laps:10,best:90000,inc:0},103:{s:'F',laps:10,best:90250,inc:0},104:{s:'F',laps:10,best:91000,inc:0},105:{s:'DNF',laps:5,best:91900,inc:0},
         201:{s:'F',laps:8,best:99300,inc:0},202:{s:'F',laps:8,best:99200,inc:0},203:{s:'F',laps:7,best:99900,inc:0}} } ] },
 { n:3, id:'1000003', closes:-3, q:{101:89000,102:90000,103:90200,201:99000,202:99600,203:99800},
   races:[
    { A:[101,102,103], B:[201,202,203], d:{101:{s:'F',laps:10,best:89500,inc:0},102:{s:'F',laps:10,best:90000,inc:0},103:{s:'F',laps:10,best:90100,inc:3},201:{s:'F',laps:8,best:99100,inc:0},202:{s:'F',laps:8,best:99300,inc:0},203:{s:'F',laps:8,best:99500,inc:0}} },
    { A:[101,103,102], B:[203,201,202], d:{101:{s:'F',laps:10,best:89400,inc:0},102:{s:'F',laps:10,best:90000,inc:0},103:{s:'F',laps:10,best:90300,inc:0},201:{s:'F',laps:8,best:99200,inc:0},202:{s:'F',laps:8,best:99400,inc:0},203:{s:'F',laps:8,best:99100,inc:0}} } ] },
 { n:4, id:'1000004', closes:-1, q:{101:90000,102:89900,103:91000,104:91200,105:91400,201:99900,202:99800,203:100000},
   races:[
    { A:[102,101,103,104,105], B:[202,201,203], d:{101:{s:'F',laps:10,best:90100,inc:0},102:{s:'F',laps:10,best:90000,inc:0},103:{s:'F',laps:10,best:91000,inc:0},104:{s:'F',laps:10,best:91100,inc:0},105:{s:'F',laps:10,best:91300,inc:0},201:{s:'F',laps:8,best:99900,inc:0},202:{s:'F',laps:8,best:99800,inc:0},203:{s:'F',laps:8,best:100100,inc:0}} },
    { A:[102,101,103,104,105], B:[202,201,203], d:{101:{s:'F',laps:10,best:90100,inc:0},102:{s:'F',laps:10,best:90000,inc:0},103:{s:'F',laps:10,best:91000,inc:0},104:{s:'F',laps:10,best:91100,inc:0},105:{s:'F',laps:10,best:91300,inc:0},201:{s:'F',laps:8,best:99900,inc:0},202:{s:'F',laps:8,best:99800,inc:0},203:{s:'F',laps:8,best:100100,inc:0}} } ] },
];
/* steward actions, as rows of the Penalties tab */
const PEN=[
 {'Penalty ID':'P1','Round ID':'1000002','Session':'Race','User ID':'101','Type':'dsq','Amount':'','Reverses':''},                 // steward DSQ of 101 in R2 race 1 only
 {'Penalty ID':'P2','Round ID':'1000002','Session':'Race','User ID':'201','Type':'points','Amount':'3','Reverses':''},             // 3 points on 201
 {'Penalty ID':'P3','Round ID':'1000001','Session':'Race','User ID':'103','Type':'points','Amount':'5','Reverses':''},
 {'Penalty ID':'P4','Round ID':'1000001','Session':'Race','User ID':'103','Type':'reverse','Amount':'','Reverses':'P3'},          // reversed: must not count
 {'Penalty ID':'P5','Round ID':'1000003','Session':'','User ID':'101','Type':'dsq','Amount':'','Reverses':''},                    // policy DSQ: whole night R3 for 101, who has pole
 {'Penalty ID':'P6','Round ID':'1000004','Session':'Race2','User ID':'102','Type':'points','Amount':'1','Reverses':''}             // a penalty inside the round still in its window
];
const roundTpl=(r)=>({'Round ID':r.id,'Season ID':'S-E2E','Round':String(r.n),'Type':'Race','Date':'2026-11-'+String(r.n+1).padStart(2,'0'),'Server online':'20:00','Time zone':'America/Detroit','Layout ID':'1','Track':'Hungaroring','Layout':'Grand Prix','Server name':'RC '+r.id,'Status':'Provisional','Results received':'x','Protest closes':fmtT(nowMs+r.closes*DAY)});

function buildFile(r){
  const mk=(type,order,d,qual)=>{
    const players=[]; const pos={};
    Object.keys(order).forEach(c=>order[c].forEach((u,i)=>{pos[u]=[i+1,c];}));
    const all=[]; let gpos=0; ['A','B'].forEach(c=>order[c].forEach(u=>{all.push(u);}));
    all.forEach((u,gi)=>{
      const c=DRV[u], inClass=pos[u][0], x=qual?{s:'F',laps:1,best:r.q[u],inc:0}:d[u];
      const laps=[]; const nl=x.laps;
      for(let l=1;l<=nl;l++){ const t=(x.best>0?x.best+ (l===1?3000:500*(l%3)):80000); const inc=(l===1&&x.inc>0&&!qual)?[{Type:0,Points:x.inc,OtherUserId:0}]:[];
        laps.push({Time:t,SectorTimes:[Math.round(t/3),Math.round(2*t/3),t],Valid:true,Position:gi+1,PositionInClass:inClass,PitStopOccured:false,Incidents:inc}); }
      if(x.best>0&&laps.length){ const k=laps.findIndex(z=>true); laps[Math.min(1,laps.length-1)].Time=x.best; laps[Math.min(1,laps.length-1)].SectorTimes=[Math.round(x.best/3),Math.round(2*x.best/3),x.best]; if(laps.length===1) laps[0].Time=x.best; }
      const fs_=qual?'None':({F:'Finished',DNF:'DidNotFinish',DSQ:'Disqualified',NS:'None'})[x.s];
      const total= qual?0: (x.s==='F'? laps.reduce((a,l)=>a+l.Time,0) : (x.s==='DSQ'?0:0));
      players.push({UserId:u,FullName:NAME[u],Username:NAME[u].split(' ')[0].toLowerCase(),CarId:CAR[c],Car:'Car '+c,LiveryId:1,CarPerformanceIndex:0,Position:gi+1,PositionInClass:inClass,StartPosition:gi+1,StartPositionInClass:inClass,
        BestLapTime:x.s==='DSQ'?-1000:(x.best>0?x.best:-1000),TotalTime:total,FinishStatus:fs_,RaceSessionLaps:laps});
    });
    return {Type:type,Players:players};
  };
  const sessions=[];
  const qo={A:r.races[0].A.slice(),B:r.races[0].B.slice()};
  const sortQ=c=>qo[c].filter(u=>r.q[u]!==undefined).sort((a,b)=>(r.q[a]||9e9)-(r.q[b]||9e9));
  sessions.push(mk('Qualify',{A:sortQ('A'),B:sortQ('B')},null,true));
  r.races.forEach((rc,i)=>sessions.push(mk(i===0?'Race':'Race'+(i+1),{A:rc.A,B:rc.B},rc.d,false)));
  return {Server:'RC '+r.id,StartTime:Math.floor((nowMs+r.closes*DAY)/1000),Sessions:sessions.filter(Boolean)};
}

/* ---- load into the tabs, as Confirm would ---- */
for(const k of Object.keys(T)) T[k].length=0;
const season={version:1,seasonId:'S-E2E',name:'E2E Season',prefix:'RC',liveries:[],rules:{},preset:2,assists:{},weekend:{Practice:{len:15,unit:'M',start:1},Qualify:{len:15,unit:'M',start:1},Race1:{len:10,unit:'L',start:1},Race2:{len:10,unit:'L',start:1}},
  points:{tables:{'1703':TABLE.A.join(','),'1687':TABLE.B.join(',')},pole:POLE,fastestLap:FAST,clean:CLEAN,dropWeeks:DROPS},format:{multi:true,races:2,race2:true,pole:true,fastest:true,clean:true},rounds:ROUNDS.map(r=>({id:r.id,password:'x',layoutId:1}))};
ctx.__season=season; vm.runInContext('rcLoadSeason_=function(){return {ok:true,season:__season}};',ctx);
T.Seasons.push({'Season ID':'S-E2E','Name':'E2E Season','Status':'Active','First round':'2026-11-02'});
ROUNDS.forEach(r=>{ T.Rounds.push(roundTpl(r)); const notes=[]; const rd=ctx.rcReadFile_(r.id,'S-E2E',buildFile(r),classOf,'PROVISIONAL',notes); rd.resultRows.forEach(x=>T.Results.push(x)); rd.lapRows.forEach(x=>T.Laps.push(x)); if(notes.length) console.log('R'+r.n+' notes:',notes.join(' | ')); });
T.Rounds.push(Object.assign(roundTpl({n:5,id:'1000005',closes:5}),{'Status':'Cancelled','Results received':''}));
T.Rounds.push(Object.assign(roundTpl({n:6,id:'1000006',closes:9}),{'Status':'Scheduled','Results received':'','Protest closes':''}));
Object.keys(NAME).forEach(u=>T.Drivers.push({'User ID':u,'Name':NAME[u],'Country':'US'}));
T.Penalties.push(...PEN);
T.Protests.push({'Protest ID':'PR1','Season ID':'S-E2E','Round ID':'1000004','Race':'1','Filed by':'101','Against':'102','Self':'','Lap':'3','Reason':'Contact','Narrative':'SECRET NARRATIVE','Filed':'x','Status':'Filed','Outcome':'','Penalty':'','Penalty ID':'','Comment':'','Ruled':'','Ruled by':'','History':''});

/* ===== t36: class change = automatic DSQ (Acknowledge), car change = last car raced, bye weeks published ===== */
const rows=(n,id,uid,car,cls,sess)=>({'Round ID':id,'Session':sess||'Race','User ID':uid,'Car ID':car,'Class ID':cls,'Livery ID':String(100+n),'Status':'FINAL'});
const rds=[{'Round ID':'a','Round':1},{'Round ID':'b','Round':2},{'Round ID':'c','Round':3}];
const RS=[ rows(1,'a','1','10','X'), rows(1,'a','2','10','X'), rows(1,'a','3','10','X'),
  rows(2,'b','1','11','X'), rows(2,'b','2','10','X'), rows(2,'b','3','11','X'),
  rows(3,'c','1','11','X'), rows(3,'c','2','20','Y'), rows(3,'c','3','12','X') ];
const S=(dec)=>ctx.rcLockScan_(rds,id=>RS.filter(x=>x['Round ID']===id),r=>r['Class ID'],dec);
let scan=S({});
ok(scan.lock['1'].carId==='11','car switch with no decision yet: the new car (11) already shows as their car');
ok(scan.changes.filter(c=>c.userId==='1').length===1&&scan.changes.find(c=>c.userId==='1').prevCar==='10','undecided: one flag, against the old car; later rounds in the same new car are not flagged again');
scan=S({'b|1':'dsq'});
ok(scan.changes.filter(c=>c.userId==='1').length===2&&scan.changes.find(c=>c.userId==='1').prevCar==='10','DSQ for the car switch: the old car (10) is kept, so the next round in the new car is flagged again');
scan=S({'b|1':'dsq','c|1':'dsq'});
ok(scan.lock['1'].carId==='10','DSQ on every switch: they keep the old car (10)');
scan=S({'b|1':'cleared'});
ok(scan.lock['1'].carId==='11'&&scan.lock['1'].liveryId==='102','Leave it: the new car (11) and its livery become their car');
ok(scan.changes.filter(c=>c.userId==='1').length===1,'Leave it: no flag in the next round in the same car');
scan=S({'b|3':'cleared','c|3':'cleared'});
ok(scan.lock['3'].carId==='12'&&scan.changes.filter(c=>c.userId==='3').length===2,'two switches, both left: profile car is the last (12), two flags');
scan=S({'b|3':'dsq','c|3':'cleared'});
ok(scan.lock['3'].carId==='12','a DSQ on the first switch and Leave it on the second: the second car (12) is theirs');
scan=S({'c|2':'cleared'});
ok(scan.lock['2'].carId==='10'&&scan.lock['2'].cls==='X','class change, even left: class and car stay locked');
const cc=scan.changes.find(c=>c.userId==='2'); ok(cc&&cc.n===3&&cc.cls==='Y'&&cc.prevCls==='X','class change is flagged with the class it came from');
ok(Object.keys(ctx.rcPolicyDecisions_([{'Protest ID':'policy','Type':'cleared','Round ID':'b','User ID':'1','Penalty ID':'P1'},{'Protest ID':'policy','Type':'dsq','Round ID':'c','User ID':'1','Penalty ID':'P2'},{'Type':'reverse','Reverses':'P2','Penalty ID':'P3'},{'Protest ID':'PR1','Type':'dsq','Round ID':'c','User ID':'9','Penalty ID':'P4'}])).join()==='b|1','decisions: a reversed one and a protest DSQ are not counted');
/* qualifying in another class does not raise a flag; a race does */
const QS=[ rows(1,'a','4','10','X'), rows(2,'b','4','10','X'), rows(2,'b','4','20','Y','Qualify'), rows(1,'a','5','10','X'), rows(2,'b','5','20','Y') ];
const scanQ=ctx.rcLockScan_(rds,id=>QS.filter(x=>x['Round ID']===id),r=>r['Class ID']);
ok(!scanQ.changes.some(c=>c.userId==='4'),'qualifying only in another class: no flag');
ok(scanQ.changes.some(c=>c.userId==='5'&&c.cls==='Y'),'racing in another class: flagged');
/* the real flow: 105 turns up in a class B car in R4 */
T.Results.filter(x=>x['Round ID']==='1000004'&&String(x['User ID'])==='105').forEach(x=>{x['Car ID']='1686';x['Class ID']='1687';});
const find105=()=>ctx.rcPolicyFlags_('S-E2E',T.Penalties,{}).find(f=>f.userId==='105');
let fl=find105();
ok(fl&&fl.classChange&&fl.state==='open','class change flag is open');
const call=(d,c)=>ctx.rcRuleFlag_({roundId:'1000004',userId:'105',decision:d,comment:c},'Matt');
/* alert lines, end season, public notes while it is open */
ok(ctx.rcFlagLines_('1000004').some(l=>/CLASS CHANGE/.test(l)&&/Decide on the Stewarding page/.test(l)),'the upload alert has a line for the open class change');
ok(ctx.rcFlagLines_('1000001').length===0,'a round with no flag has no alert line');
ok(ctx.rcEndState_('S-E2E').blockers.indexOf('flags-open')>=0&&ctx.rcEndState_('S-E2E').openFlags===1,'End season is blocked while a flag is open');
let pub=ctx.rcBuildLeague_().seasons[0].policy.filter(x=>x.driver==='105');
ok(pub.length===1&&pub[0].kind==='class'&&pub[0].state==='open'&&pub[0].round===4,'public data lists the open class change');
/* decisions: DSQ needs a comment; Leave it does not */
ok(call('acknowledge','').error==='bad-decision','an unknown decision is refused (it never clears by accident)');
ok(call('dsq','short').error==='comment-needed','DSQ needs a comment of at least 10 characters');
ok(call('dsq','Raced class B in round 4.').ok===true,'DSQ works for a class change');
let pr=T.Penalties.filter(p=>p['Protest ID']==='policy'&&String(p['User ID'])==='105');
ok(pr.length===1&&pr[0]['Type']==='dsq'&&pr[0]['Session']===''&&pr[0]['Reason']==='Raced class B in round 4.','DSQ is a whole-night row with the comment');
ok(find105().state==='dsq','flag shows the DSQ');
ok(call('clear','').error==='already-decided','a second decision is refused until undone');
pub=ctx.rcBuildLeague_().seasons[0].policy.filter(x=>x.driver==='105');
ok(pub.length===1&&pub[0].state==='dsq'&&pub[0].comment==='Raced class B in round 4.','public data shows the DSQ with the steward comment');
ok(ctx.rcEndState_('S-E2E').blockers.indexOf('flags-open')<0,'End season is no longer blocked by the flag once it is decided');
/* undo, then Leave it */
ok(ctx.rcReverseFlag_({penaltyId:pr[0]['Penalty ID']},'Matt').ok===true&&find105().state==='open','Undo reopens the flag');
ok(call('clear','').ok===true,'Leave it works for a class change');
pub=ctx.rcBuildLeague_().seasons[0].policy.filter(x=>x.driver==='105');
ok(pub.length===1&&pub[0].state==='cleared'&&pub[0].comment==='','public data still shows a left class change, with no comment');
ok(!ctx.rcBuildLeague_().seasons[0].results.some(x=>x.driver==='105'&&x.round===4),'a left class change still does not score');
/* a car change (same class): Leave it / DSQ as before; nothing public if left */
T.Results.filter(x=>x['Round ID']==='1000003'&&String(x['User ID'])==='103').forEach(x=>{x['Car ID']='1696';x['Class ID']='1703';});
const cf=ctx.rcPolicyFlags_('S-E2E',T.Penalties,{}).find(f=>f.userId==='103'&&f.n===3);
ok(cf&&!cf.classChange&&cf.state==='open','car change flag: not a class change');
ok(ctx.rcBuildLeague_().seasons[0].policy.filter(x=>x.driver==='103').length===0,'a pending car change is not public');
ok(ctx.rcRuleFlag_({roundId:'1000003',userId:'103',decision:'clear',comment:''},'Matt').ok===true,'car change: Leave it works');
ok(ctx.rcPolicyDecisions_(T.Penalties)['1000003|103']==='cleared','Leave it is recorded as the decision the car lock reads');
ok(ctx.rcBuildLeague_().seasons[0].policy.filter(x=>x.driver==='103').length===0,'a left car change is not public');
/* bye weeks: the fixture rounds are on consecutive days, so test a bye after the last race and one before the first */
T.Rounds.push({'Round ID':'B-1','Season ID':'S-E2E','Round':'','Type':'Bye','Date':'2026-11-10','Status':'Bye'});
T.Rounds.push({'Round ID':'B-0','Season ID':'S-E2E','Round':'','Type':'Bye','Date':'2026-11-01','Status':'Bye'});
T.Rounds.push({'Round ID':'B-2','Season ID':'S-E2E','Round':'','Type':'Bye','Date':'','Status':'Bye'});
const bye=ctx.rcBuildLeague_().seasons[0].byes;
ok(bye.length===2&&bye[0].iso==='2026-11-01'&&bye[0].after===0&&bye[1].iso==='2026-11-10'&&bye[1].after===6,'bye weeks are published in date order with the race they come after (0 = before round 1, 6 = after round 6); one with no date is left out');
ok(/^\d\d\/\d\d\/\d{4}$/.test(bye[1].date)&&bye[1].date==='11/10/2026','bye date is MM/DD/YYYY');
ok(ctx.rcBuildLeague_().seasons[0].rounds.every(r=>r.n>0&&String(r.id).indexOf('B-')!==0),'bye weeks are not in the rounds list');
console.log(fails?'\nFAILED '+fails:'\nALL PASS (t36)');
