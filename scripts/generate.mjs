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
  let t=480+random(4)*5;
  for(const [limit,resume] of [...blocks,[1140,1140]]){
   while(t<limit){
    const candidates=pools[i].filter(p=>t+p.duration<=limit);
    if(!candidates.length)break;
    const {si,ui,duration}=candidates[random(candidates.length)];
    visits.push({start:t,end:t+duration,si,ui,patient:`P-${String(++patient).padStart(4,'0')}`});
    t+=duration+5+random(5)*5;
   }
   t=resume+random(4)*5;
  }
  return {id:e.id,break:{start,end},visits};
 });
 return {date,closed,staff};
});
const checks=[['Период','Все 23 даты с 8 по 30 декабря.'],['Выходные','Воскресенья закрыты; в остальные дни присутствуют все сотрудники.'],['Перерывы','Ровно один перерыв 12:00–13:00 или 13:00–14:00.'],['Свободные окна','У каждого сотрудника есть окно от 15 минут вне перерыва.'],['Границы и пересечения','Приемы соответствуют каталогу, не пересекаются и находятся в пределах 08:00–19:00.'],['Покрытие по профессиям','В каждом из двух интервалов есть сотрудник каждой профессии, свободный весь час.']].map(([name,description])=>({name,description,issues:[],status:'OK'}));
if(days.length!==23||days.some((d,i)=>d.date!==dates[i]))checks[0].issues.push('Неполный период');
for(const d of days){
 const sunday=new Date(d.date+'T00:00:00Z').getUTCDay()===0;
 if(d.closed!==sunday||(sunday?d.staff.length!==0:d.staff.length!==employees.length||employees.some(e=>d.staff.filter(s=>s.id===e.id).length!==1)))checks[1].issues.push(d.date);
 if(sunday)continue;
 for(const s of d.staff){
  const label=`${d.date}, ${s.id}`;
  if(!s.break||![720,780].includes(s.break.start)||s.break.end!==s.break.start+60)checks[2].issues.push(label);
  const busy=[...s.visits,...(s.break?[s.break]:[])].sort((a,b)=>a.start-b.start);
  let last=480,maxGap=0;
  for(const b of busy){
   if(b.start<last||b.end>1140||b.end<=b.start||('si' in b&&!pools[employees.findIndex(e=>e.id===s.id)]?.some(p=>p.si===b.si&&p.ui===b.ui&&p.duration===b.end-b.start)))checks[4].issues.push(label);
   maxGap=Math.max(maxGap,b.start-last);last=Math.max(last,b.end);
  }
  if(Math.max(maxGap,1140-last)<15)checks[3].issues.push(label);
 }
 for(const profession of professions)for(const start of [720,780]){
  const peers=d.staff.filter(s=>employees.find(e=>e.id===s.id)?.profession===profession);
  if(!peers.some(s=>[s.break,...s.visits].every(b=>b&&(b.end<=start||b.start>=start+60))))checks[5].issues.push(`${d.date} · ${start/60}:00–${start/60+1}:00 · ${profession}${peers.length===1?' (единственный сотрудник)':''}`);
 }
}
checks.forEach((c,i)=>{if(c.issues.length)c.status=i===5?'Предупреждение':'Ошибка';});
checks.push({name:'Интерпретация PDF',description:'Сопоставление направлений и каталога требует подтверждения.',status:'Предупреждение',issues:[...assumptions,...rounding]});
const stats={employees:employees.length,professions:professions.length,workdays:days.filter(d=>!d.closed).length,visits:patient};
writeFileSync('data/schedule.json',JSON.stringify({days,checks,stats})+'\n');
writeFileSync('validation-report.md',`# Проверка расписания\n\nПериод: 08.12–30.12.2026. Сотрудников: ${stats.employees}; профессий: ${stats.professions}; рабочих дней: ${stats.workdays}; приемов: ${stats.visits}.\n\n`+checks.map(c=>`## ${c.name} — ${c.status}\n\n${c.description}\n\n${c.issues.map(i=>'- '+i+'\n').join('')}`).join('\n'));
console.log(stats);if(checks.some(c=>c.status==='Ошибка'))process.exitCode=1;
