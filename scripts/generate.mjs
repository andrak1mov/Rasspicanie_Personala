import {readFileSync,writeFileSync} from 'node:fs';
const employees=JSON.parse(readFileSync('data/employees.json','utf8'));
const dates=Array.from({length:23},(_,i)=>`2026-12-${String(i+8).padStart(2,'0')}`);
const professions=[...new Set(employees.map(e=>e.profession))];
const assumptions=[
'Требует подтверждения: каталог привязан к направлениям из первой таблицы по смыслу, а не по персональной матрице допусков. Замена пломб, работа с каналами, деснами, подготовка к протезированию, обслуживание протезов, диагностика, коррекция и ретенция отнесены к соответствующим направлениям. У всех детских стоматологов одинаковый профильный каталог.',
'Требует подтверждения: «Лечащий врач» и «Профильный специалист» трактуются как роли всех сотрудников в рамках их профиля. Совместная консультация остается в справочнике, но не ставится как индивидуальный прием.',
'ФИО, стаж и длительности читаются в текстовом слое PDF. Нечитаемых значений, дефолтных длительностей и округлений в текущих данных нет.'
];
const rounding=[];
const pools=employees.map(e=>e.services.flatMap((s,si)=>s.subServices.map((sub,ui)=>{
 const original=sub.durationMinutes;
 const duration=Math.ceil((original??30)/5)*5;
 if(!Number.isFinite(duration)||duration<=0) throw new Error(`Некорректная длительность: ${sub.name}`);
 if(original!==duration) rounding.push(`${e.name}: ${sub.name} — ${original??'нет значения'} → ${duration} мин.`);
 return {si,ui,duration};
})));
function rng(seed){let n=2166136261;for(const c of seed)n=Math.imul(n^c.charCodeAt(0),16777619);return max=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return Math.floor(n/4294967296*max);};}
let patient=0;
const days=dates.map((date,di)=>{
 const closed=new Date(date+'T00:00:00Z').getUTCDay()===0;
 const staff=closed?[]:employees.map((e,i)=>{
  const peers=employees.filter(p=>p.profession===e.profession);
  const rank=(peers.indexOf(e)+di)%peers.length;
  const start=rank%2?780:720, end=start+60;
  const reserved=rank<2?[start===720?780:720,start===720?840:780]:null;
  const blocks=[[start,end],...(reserved?[reserved]:[])].sort((a,b)=>a[0]-b[0]);
  const random=rng(e.name+date), visits=[];
  // Tile each open segment exactly. A reserved coverage window must not
  // merge with another gap, so require a visit on its exposed edge.
  let cursor=480;
  for(const [limit,resume] of [...blocks,[1140,1140]]){
   if(cursor===limit){cursor=resume;continue;}
   const requireFirst=reserved?.[1]===cursor, requireLast=reserved?.[0]===limit;
   const needsWindow=!reserved&&cursor===480;
   const failed=new Set();
   function tile(t,previousFree,hasWindow){
    if(t===limit)return (!requireLast||!previousFree)&&(!needsWindow||hasWindow)?[]:null;
    const key=`${t}/${previousFree}/${hasWindow}`;
    if(failed.has(key))return null;
    const gaps=Array.from({length:13},(_,i)=>60+i*5);
    const short=Array.from({length:6},(_,i)=>30+i*5);
    const rotate=a=>{const i=random(a.length);return [...a.slice(i),...a.slice(0,i)];};
    const windows=previousFree||(requireFirst&&t===cursor)?[]:rotate(gaps).concat(rotate(short)).map(duration=>({duration}));
    const choices=rotate(pools[i]);
    for(const option of random(3)?[...windows,...choices]:[...choices,...windows]){
     const next=t+option.duration,free=!('si' in option);
     if(next>limit)continue;
     const rest=tile(next,free,hasWindow||free);
     if(rest)return [{...option,start:t,end:next},...rest];
    }
    failed.add(key);return null;
   }
   const plan=tile(cursor,false,false);
   if(!plan)throw new Error(`Невозможно заполнить смену: ${e.name}, ${date}, ${cursor}–${limit}`);
   for(const b of plan)if('si' in b)visits.push({start:b.start,end:b.end,si:b.si,ui:b.ui,patient:`P-${String(++patient).padStart(4,'0')}`});
   cursor=resume;
  }
  return {id:e.id,break:{start,end},visits};
 });
 return {date,closed,staff};
});
const checks=[['Период','Все 23 даты с 8 по 30 декабря.'],['Выходные','Воскресенья закрыты; в остальные дни присутствуют все сотрудники.'],['Перерывы','Ровно один перерыв 12:00–13:00 или 13:00–14:00.'],['Свободные окна','У каждого сотрудника есть свободное окно, и все окна (включая начало и конец смены) длятся 30–120 минут.'],['Границы и пересечения','Приемы соответствуют каталогу, не пересекаются и находятся в пределах 08:00–19:00.'],['Покрытие по профессиям','В каждом из двух интервалов есть сотрудник каждой профессии, свободный весь час.']].map(([name,description])=>({name,description,issues:[],status:'OK'}));
if(days.length!==23||days.some((d,i)=>d.date!==dates[i]))checks[0].issues.push('Неполный период');
const allGaps=[];
for(const d of days){
 const sunday=new Date(d.date+'T00:00:00Z').getUTCDay()===0;
 if(d.closed!==sunday||(sunday?d.staff.length!==0:d.staff.length!==employees.length||employees.some(e=>d.staff.filter(s=>s.id===e.id).length!==1)))checks[1].issues.push(d.date);
 if(sunday)continue;
 for(const s of d.staff){
  const label=`${d.date}, ${s.id}`;
  if(!s.break||![720,780].includes(s.break.start)||s.break.end!==s.break.start+60)checks[2].issues.push(label);
  const busy=[...s.visits,...(s.break?[s.break]:[])].sort((a,b)=>a.start-b.start);
  let last=480;
  const gaps=[];
  for(const b of busy){
   if(b.start<last||b.end>1140||b.end<=b.start||('si' in b&&!pools[employees.findIndex(e=>e.id===s.id)]?.some(p=>p.si===b.si&&p.ui===b.ui&&p.duration===b.end-b.start)))checks[4].issues.push(label);
   if(b.start>last)gaps.push(b.start-last);
   last=Math.max(last,b.end);
  }
  if(last<1140)gaps.push(1140-last);
  allGaps.push(...gaps);
  if(!gaps.length||gaps.some(g=>g<30||g>120))checks[3].issues.push(`${label}: ${gaps.join(", ")||"нет окон"} мин.`);
 }
 for(const profession of professions)for(const start of [720,780]){
  const peers=d.staff.filter(s=>employees.find(e=>e.id===s.id)?.profession===profession);
  if(!peers.some(s=>[s.break,...s.visits].every(b=>b&&(b.end<=start||b.start>=start+60))))checks[5].issues.push(`${d.date} · ${start/60}:00–${start/60+1}:00 · ${profession}${peers.length===1?' (единственный сотрудник)':''}`);
 }
}
if(allGaps.length){
 const preferred=allGaps.filter(n=>n>=60&&n<=120).length;
 checks[3].description+=` Проверено окон: ${allGaps.length}; диапазон: ${Math.min(...allGaps)}–${Math.max(...allGaps)} мин.; окна 60–120 мин.: ${preferred} из ${allGaps.length}.`;
}
checks.forEach((c,i)=>{if(c.issues.length)c.status=i===5?'Предупреждение':'Ошибка';});
checks.push({name:'Интерпретация PDF',description:'Сопоставление направлений и каталога требует подтверждения.',status:'Предупреждение',issues:[...assumptions,...rounding]});
const stats={employees:employees.length,professions:professions.length,workdays:days.filter(d=>!d.closed).length,visits:patient};
writeFileSync('data/schedule.json',JSON.stringify({days,checks,stats})+'\n');
writeFileSync('validation-report.md',`# Проверка расписания\n\nПериод: 08.12–30.12.2026. Сотрудников: ${stats.employees}; профессий: ${stats.professions}; рабочих дней: ${stats.workdays}; приемов: ${stats.visits}.\n\n`+checks.map(c=>`## ${c.name} — ${c.status}\n\n${c.description}\n\n${c.issues.map(i=>'- '+i+'\n').join('')}`).join('\n'));
console.log(stats);if(checks.some(c=>c.status==='Ошибка'))process.exitCode=1;
