import {useEffect,useRef,useState} from 'react';
import employees from '../data/employees.json';
import {mutateVisit,type ScheduleDay,type Visit} from './schedule-api';

export type VisitDetail = {date:string;start:number;freeEnd?:number;visit?:Visit};
const format = (n:number) => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;

export function VisitDialog({detail,employee,days,writable,onClose,onSaved}: {
  detail:VisitDetail;employee:typeof employees[number];days:ScheduleDay[];writable:boolean;
  onClose:()=>void;onSaved:(days:ScheduleDay[],message:string)=>void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const choices = employee.services.flatMap((s,si)=>s.subServices.map((sub,ui)=>({
    si,ui,key:`${si}:${ui}`,name:`${s.name} — ${sub.name}`,duration:Math.ceil((sub.durationMinutes??30)/5)*5,
  })));
  const visit = detail.visit;
  const [date,setDate] = useState(detail.date);
  const [patient,setPatient] = useState(visit?.patient??'');
  const [startText,setStart] = useState(format(detail.start));
  const [key,setKey] = useState(visit?`${visit.si}:${visit.ui}`:choices.find(c=>c.duration <= (detail.freeEnd??0)-detail.start)?.key??'');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [confirmDelete,setConfirmDelete] = useState(false);
  const editable = writable && (!visit || !!visit.id);
  useEffect(()=>{const element=dialog.current; element?.showModal(); return ()=>element?.close();},[]);
  const choice = choices.find(c=>c.key===key);
  const [h,m] = startText.split(':').map(Number);
  const start = h*60+m;
  const end = start + (choice?.duration??0);
  async function save(remove=false) {
    if (saving || !editable) return;
    setError('');
    if (!remove && (!choice || !patient.trim() || !Number.isInteger(start) || start%5 || start<480 || end>1140)) {
      setError('Заполните пациента и услугу. Время должно быть в пределах 08:00–19:00, с шагом 5 минут.');
      return;
    }
    setSaving(true);
    try {
      const next = remove ? await mutateVisit('DELETE',visit!.id) : await mutateVisit(visit?'PUT':'POST',visit?.id,{
        date,employeeId:employee.id,patient:patient.trim(),start,si:choice!.si,ui:choice!.ui,
      });
      onSaved(next,remove?'Запись удалена.':visit?'Изменения сохранены.':'Запись создана.');
    } catch (err) {
      setError(err instanceof Error?err.message:'Не удалось обновить запись.');
      setConfirmDelete(false);
      setSaving(false);
    }
  }
  return <dialog ref={dialog} className="visit-dialog" aria-labelledby="visit-title" onCancel={e=>{e.preventDefault();if(!saving)onClose();}}>
    <div className="eyebrow">РАСПИСАНИЕ</div>
    <h2 id="visit-title">{visit?'Запись на приём':'Новая запись'}</h2>
    <p>{employee.name}</p>
    <form onSubmit={e=>{e.preventDefault();void save();}}>
      <fieldset disabled={!editable||saving||confirmDelete}>
        <label>Пациент (вымышленное имя или код)<input autoFocus={!visit} value={patient} onChange={e=>setPatient(e.target.value)} required maxLength={80} placeholder="Например, Пациент Демо" autoComplete="off"/></label>
        <label>Услуга<select value={key} onChange={e=>setKey(e.target.value)} required><option value="">Выберите услугу</option>{choices.map(c=><option key={c.key} value={c.key}>{c.name} · {c.duration} мин</option>)}</select></label>
        <div className="visit-fields">
          <label>Дата<select value={date} onChange={e=>setDate(e.target.value)}>{days.filter(d=>d.staff.some(s=>s.id===employee.id)).map(d=><option key={d.date} value={d.date}>{d.date.split('-').reverse().join('.')}</option>)}</select></label>
          <label>Начало<input type="time" value={startText} min="08:00" max="19:00" step={300} onChange={e=>setStart(e.target.value)} required/></label>
          <label>Окончание<output>{choice&&Number.isFinite(end)?`${format(end)} · ${choice.duration} мин`:'—'}</output></label>
        </div>
      </fieldset>
      {!editable&&<p>Редактирование недоступно: для него нужен API с поддержкой записи.</p>}
      {error&&<p className="visit-error" role="alert">{error}</p>}
      {confirmDelete&&<p role="alert">Удалить эту запись из расписания?</p>}
      <div className="visit-actions">
        <button type="button" className="outline" disabled={saving} onClick={confirmDelete?()=>setConfirmDelete(false):onClose}>{confirmDelete?'Не удалять':'Закрыть'}</button>
        {editable&&visit&&<button type="button" className="outline danger" disabled={saving} onClick={()=>confirmDelete?void save(true):setConfirmDelete(true)}>{confirmDelete?'Подтвердить удаление':'Удалить запись'}</button>}
        {editable&&!confirmDelete&&<button className="outline primary" disabled={saving}>{saving?'Сохранение…':visit?'Сохранить изменения':'Создать запись'}</button>}
      </div>
    </form>
  </dialog>;
}
