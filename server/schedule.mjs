import express from 'express';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

export function createScheduleApi() {
  const employees = read('../data/employees.json');
  const {days} = read('../data/schedule.json');
  for (const day of days) for (const shift of day.staff) {
    for (const visit of shift.visits) visit.id = `visit-${visit.patient}`;
  }
  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(express.json({limit: '8kb'}));
  const error = (res, status, message) => res.status(status).json({error: message});
  const findVisit = id => {
    for (const day of days) for (const shift of day.staff) {
      const index = shift.visits.findIndex(visit => visit.id === id);
      if (index !== -1) return {shift,index};
    }
    return null;
  };
  const save = (req, res, existing) => {
    const {date,employeeId,patient,start,si,ui} = req.body ?? {};
    const shift = days.find(d => d.date === date && !d.closed)?.staff.find(s => s.id === employeeId);
    if (!shift) return error(res, 422, 'Выберите рабочую дату и сотрудника.');
    if (typeof patient !== 'string' || !patient.trim() || patient.trim().length > 80 || /[\x00-\x1f\x7f]/.test(patient)) {
      return error(res, 422, 'Укажите вымышленное имя или код пациента (до 80 символов).');
    }
    const sub = Number.isInteger(si) && Number.isInteger(ui) && employees.find(e => e.id === employeeId)?.services[si]?.subServices[ui];
    if (!sub) return error(res, 422, 'Выберите услугу из каталога сотрудника.');
    const end = Number.isInteger(start) ? start + Math.ceil((sub.durationMinutes ?? 30) / 5) * 5 : NaN;
    if (!Number.isInteger(start) || start % 5 !== 0 || start < 480 || end > 1140) {
      return error(res, 422, 'Приём должен быть между 08:00 и 19:00, начало — с шагом 5 минут.');
    }
    const id = existing ? existing.shift.visits[existing.index].id : randomUUID();
    const overlaps = b => start < b.end && end > b.start;
    if (overlaps(shift.break)) return error(res, 409, 'Приём пересекается с перерывом сотрудника.');
    if (shift.visits.some(v => v.id !== id && overlaps(v))) return error(res, 409, 'Это время уже занято другим приёмом.');
    if (existing) existing.shift.visits.splice(existing.index, 1);
    shift.visits.push({id,patient:patient.trim(),start,end,si,ui});
    shift.visits.sort((a,b) => a.start-b.start);
    return res.status(existing ? 200 : 201).json({days,id});
  };
  api.route('/')
    .get((_req,res) => res.json({days}))
    .post((req,res) => save(req,res,null));
  api.route('/:id')
    .put((req,res) => {
      const existing = findVisit(req.params.id);
      return existing ? save(req,res,existing) : error(res,404,'Запись не найдена. Обновите страницу.');
    })
    .delete((req,res) => {
      const existing = findVisit(req.params.id);
      if (!existing) return error(res,404,'Запись не найдена. Обновите страницу.');
      existing.shift.visits.splice(existing.index, 1);
      res.json({days});
    });
  api.use((err,_req,res,_next) => error(res, err.status === 413 ? 413 : 400, 'Не удалось прочитать JSON запроса.'));
  api.use((_req,res) => error(res,405,'Метод не поддерживается.'));
  return api;
}
