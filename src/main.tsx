import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,CalendarDays,ShieldCheck,Search,ChevronLeft,ChevronRight,ChevronDown,Clock3,Plus,CalendarRange} from 'lucide-react';
import employees from '../data/employees.json';
import {coverageIssues,fetchExternalSchedule,localSchedule,windowIssues,type ScheduleDay} from './schedule-api';
import {VisitDialog,type VisitDetail} from './visit-dialog';
import './style.css';
const weeks=['8–14 декабря','15–21 декабря','22–28 декабря','29–30 декабря'];
const names=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const fullDays=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
const time=(n:number)=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const initials=(n:string)=>n.split(' ').slice(0,2).map(x=>x[0]).join('');
const years=(n:number)=>`${n} ${n%100>=11&&n%100<=14?'лет':n%10===1?'год':n%10>=2&&n%10<=4?'года':'лет'}`;
function App(){
 const [week,W]=useState(0),[id,I]=useState(employees[0].id),[query,Q]=useState(''),[page,P]=useState('calendar'),[profile,F]=useState(false),[detail,D]=useState<VisitDetail|null>(null),[notice,N]=useState('');
 const [external,E]=useState<ScheduleDay[]|null|undefined>(undefined);
 useEffect(()=>{const controller=new AbortController();void fetchExternalSchedule(controller.signal).then(days=>{if(!controller.signal.aborted)E(days);});return ()=>controller.abort();},[]);
 const activeDays:ScheduleDay[]=external??localSchedule.days;
 const checks=external?localSchedule.checks.filter(c=>c.name!=='Интерпретация PDF').map(c=>{
   if(c.name==='Свободные окна'){
     const issues=windowIssues(external);
     return {...c,issues,status:issues.length?'Предупреждение':'OK',description:'Целевой диапазон окон — 30–120 минут. Ручные изменения могут изменить длину окон; отклонения перечислены здесь.'};
   }
   if(c.name!=='Покрытие по профессиям')return c;
   const issues=coverageIssues(external);
   return {...c,issues,status:issues.length?'Предупреждение':'OK'};
 }):localSchedule.checks;
 const writable=!!external?.every(d=>d.staff.every(s=>s.visits.every(v=>v.id)));
 const employee=employees.find(e=>e.id===id)??employees[0];
 const filtered=employees.filter(e=>e.name.toLocaleLowerCase('ru').replaceAll('ё','е').includes(query.trim().toLocaleLowerCase('ru').replaceAll('ё','е')));
 const days=Array.from({length:7},(_,i)=>{const n=8+week*7+i;return {key:n,label:n<=31?`${n}.12`:`0${n-31}.01`,dow:(i+2)%7,data:activeDays[week*7+i]};});
 const change=(p:string)=>{P(p);F(false);};
 return <div className="app"><aside className="sidebar"><div className="brand"><div className="logo"><Plus size={23}/></div><div>Дентал<span>План</span><small>РАСПИСАНИЕ КЛИНИКИ</small></div></div><div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav><button className={page==='calendar'?'active':''} onClick={()=>change('calendar')}><CalendarDays/> Расписание</button><button className={page==='check'?'active':''} onClick={()=>change('check')}><ShieldCheck/> Проверка расписания</button></nav><div className="staff"><div className="navlabel stafflabel">СОТРУДНИКИ <span>{employees.length}</span></div><label className="search"><Search size={17}/><input aria-label="Поиск сотрудника по фамилии" placeholder="Поиск по фамилии" value={query} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&filtered[0]){I(filtered[0].id);change('calendar');}}}/></label><div className="stafflist">{filtered.map((e,i)=><button key={e.id} className={page==='calendar'&&id===e.id?'selected':''} onClick={()=>{I(e.id);change('calendar')}}><span className={`avatar av${i%5}`}>{initials(e.name)}</span><span className="stafftext"><strong>{e.name}</strong><small>{e.profession} · {years(e.experienceYears)}</small></span></button>)}{!filtered.length&&<p className="empty">Сотрудники не найдены</p>}</div></div><div className="sandbox"><span className="dot"/> Демонстрационный режим</div></aside>
 <main><div className="top"><span><Activity size={16}/> Клиника <b>/</b> {page==='check'?'Проверка расписания':'Расписание'}</span><span className="month"><CalendarRange size={15}/> Декабрь 2026</span></div><div className="content"><header><div className="eyebrow">УПРАВЛЕНИЕ ГРАФИКОМ</div><h1>Стоматология — расписание сотрудников</h1><p>Рабочие смены, приёмы и свободные окна специалистов клиники.</p></header>
 {page==='check'?<section className="panel checks"><h2>Проверка расписания</h2><p>{activeDays.filter(d=>!d.closed).length} рабочих дней · {activeDays.reduce((n,d)=>n+d.staff.reduce((sum,s)=>sum+s.visits.length,0),0)} фиктивных приёмов · Источник: {external?'API (внешний сервис)':external===null?'локальный файл':'подключение к API…'}</p>{checks.map(c=><article key={c.name}><div className="checkhead"><strong>{c.name}</strong><span className={c.status==='OK'?'ok':'warn'}>{c.status}</span></div><p>{c.description}</p>{c.issues.length>0&&<ul>{c.issues.map(x=><li key={x}>{x}</li>)}</ul>}</article>)}</section>:<>
 <section className="panel person"><div className="personrow"><span className="avatar big">{initials(employee.name)}</span><div><h2>{employee.name}</h2><p>{employee.profession} <span>·</span> Стаж: {years(employee.experienceYears)}</p></div><button className="outline profile" onClick={()=>F(!profile)} aria-expanded={profile}>Услуги и длительности <ChevronDown size={16}/></button></div>{profile&&<div className="services">{employee.services.map(s=><article key={s.name}><strong>{s.name}</strong>{s.subServices.map(x=><div key={x.name}>{x.name}<b>{x.durationMinutes??30} мин</b></div>)}</article>)}</div>}</section>
 {notice&&<p className="schedule-notice" role="status">{notice}</p>}
 <section className="panel calendar"><div className="toolbar"><div className="week"><div className="weekicon"><CalendarDays size={20}/></div><div><h2>{weeks[week]}</h2><small>Неделя {week+1} из 4 · 2026</small></div></div><div className="controls"><button className="reset" onClick={()=>W(0)} disabled={!week}>К первой неделе</button><button className="outline" disabled={!week} onClick={()=>W(week-1)} aria-label="Предыдущая неделя"><ChevronLeft size={17}/><span>Предыдущая</span></button><button className="outline" disabled={week===3} onClick={()=>W(week+1)} aria-label="Следующая неделя"><span>Следующая</span><ChevronRight size={17}/></button></div></div>
 <div className="legend"><span><i className="visitdot"/> Приём</span><span><i className="breakdot"/> Перерыв</span><span><i className="freedot"/> Свободное окно</span><span><i className="offdot"/> Выходной / вне периода</span></div><div className="grid"><div className="axis"><div className="dayhead"><Clock3 size={16}/></div><div className="axisbody">{Array.from({length:22},(_,i)=><span key={i} style={{top:i*32}}>{time(480+i*30)}</span>)}</div></div>{days.map(({key,label,dow,data})=>{
 const day=data?.staff.find(s=>s.id===id);
 const busy=day?[{...day.break,kind:'break' as const},...day.visits.map(v=>({...v,kind:'visit' as const}))].sort((a,b)=>a.start-b.start):[];
 const slots: Array<typeof busy[number]|{start:number;end:number;kind:'free'}>=[];let last=480;
 for(const b of busy){if(b.start>last)slots.push({start:last,end:b.start,kind:'free'});slots.push(b);last=b.end;}
 if(day&&1140>last)slots.push({start:last,end:1140,kind:'free'});
 return <div className={`day ${!day?'off':''}`} key={key}><div className="dayhead"><span className="shortday">{names[dow]}</span><span className="longday">{fullDays[dow]}</span><strong>{label}</strong></div><div className="daybody">{!day?<div className="closed">{data?'Выходной':'Вне периода'}</div>:slots.map(b=>{
 const service=b.kind==='visit'?employee.services[b.si]:null;
 const sub=b.kind==='visit'?service?.subServices[b.ui]:null;
 const info=`${time(b.start)}–${time(b.end)} · ${b.end-b.start} мин`;
 const title=sub?.name??(b.kind==='break'?'Перерыв':'Свободно');
 const patient=b.kind==='visit'?`Пациент ${b.patient}`:'';
 const style={top:(b.start-480)*32/30,height:(b.end-b.start)*32/30-2};
 const text=<><small>{time(b.start)}–{time(b.end)}</small><strong>{title}</strong></>;
 return b.kind==='visit'?<button className={`slot visit tone${b.si%3} ${b.end-b.start<35?'compact':''}`} key={b.start} style={style} title={`${patient}\n${service?.name}: ${title}\n${info}`} aria-label={`${patient}, ${title}, ${info}`} onClick={()=>{N('');D({date:data.date,start:b.start,visit:b});}}>{text}</button>:b.kind==='free'&&writable?<button key={b.start} className={`slot free ${b.end-b.start<35?'compact':''}`} style={style} title={`Новая запись · ${info}`} aria-label={`Новая запись, ${data.date}, ${info}`} onClick={()=>{N('');D({date:data.date,start:b.start,freeEnd:b.end});}}>{text}</button>:<div key={b.start} className={`slot ${b.kind} ${b.end-b.start<35?'compact':''}`} style={style} title={`${title} · ${info}`}>{text}</div>;
 })}</div></div>;
 })}</div></section></>}
 <footer>ДенталПлан <span>·</span> Учебная МИС. Все записи о приёмах вымышлены.</footer></div></main>
 {detail&&<VisitDialog detail={detail} employee={employee} days={activeDays} writable={writable} onClose={()=>D(null)} onSaved={(updated,message)=>{E(updated);D(null);N(message);}}/>}</div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
