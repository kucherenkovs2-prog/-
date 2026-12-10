import React from 'react';
import {AppState} from '../types';
import {getPevznerObj, getTodayStr, normalizeDateStr} from '../utils/storage';

interface Props {
  state: AppState;
}

export const DoctorPrintArea: React.FC<Props> = ({state}) => {
  const p = state.profile;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 29);
  const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

  const sortedHealth = [...state.health]
    .filter((h) => normalizeDateStr(h.date) >= cutoffStr)
    .sort((a, b) => `${normalizeDateStr(a.date)} ${a.time}`.localeCompare(`${normalizeDateStr(b.date)} ${b.time}`));

  const bp30 = sortedHealth.filter((h) => Number(h.bp_sys) > 0 && Number(h.bp_dia) > 0).slice(-30);
  const sg30 = sortedHealth.filter((h) => Number(h.blood_sugar) > 0).slice(-30);
  const meds = state.medications.filter((m) => String(m.active).toUpperCase() !== 'FALSE');
  const logs30 = state.medicationLogs.filter((l) => normalizeDateStr(l.date) >= cutoffStr);
  const taken30 = logs30.filter((l) => l.status === 'taken').length;
  const skipped30 = logs30.filter((l) => l.status === 'skipped').length;
  const latestRep = state.reports[state.reports.length - 1];

  const avgSys = bp30.length ? Math.round(bp30.reduce((s, x) => s + Number(x.bp_sys), 0) / bp30.length) : '—';
  const avgDia = bp30.length ? Math.round(bp30.reduce((s, x) => s + Number(x.bp_dia), 0) / bp30.length) : '—';
  const avgSg = sg30.length
    ? (sg30.reduce((s, x) => s + Number(x.blood_sugar), 0) / sg30.length).toFixed(1)
    : '—';

  const parseTimes = (val: string) => {
    try {
      const arr = JSON.parse(val);
      return Array.isArray(arr) ? arr.join(', ') : val;
    } catch {
      return val;
    }
  };

  return (
    <div id="doctorPrintArea">
      <div className="flex justify-between items-end border-b-2 border-slate-900 pb-2 mb-3">
        <div>
          <h1 className="text-lg font-extrabold m-0">Медицинский дневник пациента (30 дней)</h1>
          <div className="text-[11px] text-slate-600 mt-1">
            Сформировано в NutriCalc AI · {getTodayStr()}
          </div>
        </div>
        <div className="text-right text-[11px]">
          <div>
            Пол: <b>{p.gender === 'female' ? 'Жен.' : 'Муж.'}</b> · Возраст: <b>{p.age}</b> · Рост:{' '}
            <b>{p.height} см</b> · Вес: <b>{p.weight} кг</b>
          </div>
          <div>
            Диета: <b>{getPevznerObj(p.pevzner_diet).short}</b>
          </div>
        </div>
      </div>

      <h2 className="text-xs font-bold mt-3 mb-1">
        1. Принимаемые препараты (Дисциплина 30 дн: принято {taken30}, пропущено {skipped30})
      </h2>
      {meds.length ? (
        <table>
          <thead>
            <tr>
              <th>Препарат</th>
              <th>Доза</th>
              <th>Норма</th>
              <th>График</th>
              <th>Примечание</th>
            </tr>
          </thead>
          <tbody>
            {meds.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.dosage}</td>
                <td>{m.daily_norm}</td>
                <td>{m.schedule_type === 'as_needed' ? 'SOS' : parseTimes(m.times_json)}</td>
                <td>{m.notes || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-[11px] text-slate-500">Препараты не настроены.</p>
      )}

      <h2 className="text-xs font-bold mt-4 mb-1">
        2. Артериальное давление (Среднее за 30 дн: {avgSys}/{avgDia} мм рт. ст.)
      </h2>
      {bp30.length ? (
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Время</th>
              <th>SYS</th>
              <th>DIA</th>
              <th>Ср.АД</th>
              <th>Пульс</th>
              <th>Рука</th>
              <th>Комментарий</th>
            </tr>
          </thead>
          <tbody>
            {[...bp30].reverse().map((h) => (
              <tr key={h.id}>
                <td>{normalizeDateStr(h.date)}</td>
                <td>{h.time}</td>
                <td>{h.bp_sys}</td>
                <td>{h.bp_dia}</td>
                <td>{Math.round((Number(h.bp_sys) + 2 * Number(h.bp_dia)) / 3)}</td>
                <td>{h.pulse || '—'}</td>
                <td>{h.arm || 'Л'}</td>
                <td>{h.notes || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-[11px] text-slate-500">Нет замеров давления.</p>
      )}

      <h2 className="text-xs font-bold mt-4 mb-1">
        3. Глюкоза крови (Среднее за 30 дн: {avgSg} ммоль/л)
      </h2>
      {sg30.length ? (
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Время</th>
              <th>Ммоль/л</th>
              <th>Условия</th>
              <th>Комментарий</th>
            </tr>
          </thead>
          <tbody>
            {[...sg30].reverse().map((h) => (
              <tr key={h.id}>
                <td>{normalizeDateStr(h.date)}</td>
                <td>{h.time}</td>
                <td>{h.blood_sugar}</td>
                <td>{h.sugar_context}</td>
                <td>{h.notes || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-[11px] text-slate-500">Нет замеров глюкозы.</p>
      )}

      {latestRep && (
        <>
          <h2 className="text-xs font-bold mt-4 mb-1">
            4. Последнее заключение по питанию ({normalizeDateStr(latestRep.date)}, {latestRep.score}/100)
          </h2>
          <div className="text-[11px] whitespace-pre-line border border-slate-300 p-2 rounded">
            {latestRep.summary_text}
          </div>
        </>
      )}
    </div>
  );
};
