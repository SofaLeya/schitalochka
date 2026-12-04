const date = '2027-03-15';
const source = {
  kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', net: true, tax: 0,
  start: '2026-01-01', dates: [25, 10], method: 'days', days: [1, 2, 3, 4, 5],
  hours: 8, share: 40, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 39,
};
const state = {
  v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
  cur: 'RUB', planFrom: date, dayLimit: 1600,
  accounts: [{ id: 'main', name: 'Основная карта', type: 'main', start: 42000 }],
  entries: [], recur: [], rules: [], leaveLog: [], rucal: {}, ui: { vacYear: 2027 },
  incomes: [
    { id: 'mayak', name: 'Студия «Маяк»', day: 25, source: { ...source, amount: 100000 } },
    { id: 'vector', name: 'Бюро «Вектор»', day: 25, source: { ...source, amount: 48000 } },
  ],
  periods: [{
    id: 'summer', kind: 'vac', from: '2027-07-12', to: '2027-07-18', status: 'draft',
    sourceIds: ['mayak', 'vector'], policies: { mayak: 'paidLeave', vector: 'paidLeave' },
  }],
};
const seed = `T='${date}';S=migrate(${JSON.stringify(state)});
S.seenVer=APP_VER;dayTick=function(){};
tab='plan';itab='vac';ptab='m';render();`;
module.exports = { seed };
