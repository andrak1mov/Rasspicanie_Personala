import employees from '../data/employees.json';
import local from '../data/schedule.json';

type SeedDay = typeof local.days[number];
type SeedShift = SeedDay['staff'][number];
export type Visit = SeedShift['visits'][number] & {id?: string};
export type ScheduleDay = Omit<SeedDay,'staff'> & {staff: (Omit<SeedShift,'visits'> & {visits: Visit[]})[]};
export type VisitInput = {date:string;employeeId:string;patient:string;start:number;si:number;ui:number};
export const localSchedule = local;
const endpoint = import.meta.env.VITE_SCHEDULE_API_URL || '/api/external-schedule';
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function parse(payload: unknown): ScheduleDay[] {
  if (!record(payload) || !Array.isArray(payload.days) || payload.days.length !== local.days.length) {
    throw new Error('Неверный период расписания');
  }
  const inputDays = payload.days as unknown[];
  const seenIds = new Set<string>();
  return local.days.map(expected => {
    const day: unknown = inputDays.find((d: unknown) => record(d) && d.date === expected.date);
    if (!record(day) || day.closed !== expected.closed || !Array.isArray(day.staff) || day.staff.length !== expected.staff.length) {
      throw new Error(`Неверная смена: ${expected.date}`);
    }
    const staff = expected.staff.map(({id}) => {
      const shift: unknown = (day.staff as unknown[]).find(s => record(s) && s.id === id);
      const employee = employees.find(e => e.id === id)!;
      if (!record(shift) || !record(shift.break) || !Array.isArray(shift.visits)) throw new Error('Неверный формат смены');
      const {start,end} = shift.break;
      if ((start !== 720 && start !== 780) || end !== start+60) throw new Error('Неверное время перерыва');
      const pause = {start,end};
      const visits = (shift.visits as unknown[]).map(v => {
        if (!record(v)) throw new Error('Неверный формат приёма');
        const {start,end,si,ui,patient,id:visitId} = v;
        if (!integer(start) || !integer(end) || start % 5 || end % 5 || !integer(si) || !integer(ui) || typeof patient !== 'string' || !patient.trim() || patient.length > 80) throw new Error('Неверные поля приёма');
        const sub = employee.services[si]?.subServices[ui];
        if (!sub || end-start !== Math.ceil((sub.durationMinutes ?? 30)/5)*5 || end <= start) throw new Error('Неверная услуга, длительность или ID приёма');

        if (visitId !== undefined) {
          if (typeof visitId !== 'string' || !visitId || seenIds.has(visitId)) throw new Error('Неверный ID приёма');
          seenIds.add(visitId);
        }
        return {start,end,si,ui,patient,id:visitId};
      });
      let last = 480;
      for (const b of [pause,...visits].sort((a,b) => a.start-b.start)) {
        if (b.start < last || b.end > 1140) throw new Error('Приём вне смены или пересечение');
        last = b.end;
      }
      return {id,break:pause,visits};
    });
    return {date: expected.date, closed: expected.closed, staff};
  });
}

export function coverageIssues(days: ScheduleDay[]): string[] {
  const professions = [...new Set(employees.map(e => e.profession))];
  return days.filter(d => !d.closed).flatMap(d => professions.flatMap(p => [720,780].flatMap(t =>
    d.staff.some(s => employees.find(e => e.id === s.id)?.profession === p &&
      [s.break,...s.visits].every(b => b.end <= t || b.start >= t+60))
      ? [] : [`${d.date} · ${t/60}:00–${t/60+1}:00 · ${p}`])));
}

export async function fetchExternalSchedule(signal: AbortSignal): Promise<ScheduleDay[] | null> {
  try {
    const response = await fetch(endpoint, {signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]), headers: {Accept:'application/json'}});
    return response.ok ? parse(await response.json()) : null;
  } catch {
    return null;
  }
}

export function windowIssues(days: ScheduleDay[]): string[] {
  return days.flatMap(d => d.staff.flatMap(s => {
    const gaps = [];
    let last = 480;
    for (const busy of [s.break,...s.visits].sort((a,b)=>a.start-b.start)) {
      if (busy.start > last) gaps.push(busy.start-last);
      last = busy.end;
    }
    if (last < 1140) gaps.push(1140-last);
    const invalid = gaps.filter(n=>n<30 || n>120);
    return !gaps.length || invalid.length ? [`${d.date} · ${employees.find(e=>e.id===s.id)?.name}: ${invalid.join(', ') || 'нет свободных окон'}${invalid.length ? ' мин.' : ''}`] : [];
  }));
}

export async function mutateVisit(method:'POST'|'PUT'|'DELETE', id?:string, input?:VisitInput): Promise<ScheduleDay[]> {
  const url = id ? `${endpoint.replace(/\/$/,'')}/${encodeURIComponent(id)}` : endpoint;
  let res: Response;
  try {
    res = await fetch(url,{method,signal:AbortSignal.timeout(8000),...(input ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(input)} : {})});
  } catch {
    throw new Error('Не удалось получить ответ API. Обновите страницу перед повторной попыткой.');
  }
  const payload: unknown = await res.json().catch(()=>null);
  if (!res.ok) throw new Error(record(payload) && typeof payload.error==='string' ? payload.error : `Запись не обновлена: ошибка API (${res.status}).`);
  try {return parse(payload);} catch {throw new Error('API вернул неизвестный формат. Обновите страницу перед повторной попыткой.');}
}
