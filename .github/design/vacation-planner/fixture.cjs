const date = '2027-03-15';
const source = {
  kind: 'tk', planMode: 'auto', basis: 'month', freq: 'twice', amount: 100000,
  net: true, method: 'fixed', share: 40, dates: [25, 10], shift: false, calendar: 'ru',
  restPolicy: 'paidLeave', start: '2026-01-01', workStart: '2026-01-01',
};
const state = {
  v: 1, setup: 1, onb: 1, simple: false, unameAsked: 1, planAsked: 1, demo: false, cur: 'RUB',
  ui: { vacYear: 2027 }, leaveLog: [], rucal: {}, recur: [], rules: [], entries: [],
  accounts: [{ id: 'main', name: 'Основная карта', type: 'main', start: 42000 }],
  incomes: [
    { id: 'a', name: 'Маяк', source: { ...source, leaveYears: { 2027: 39, 2028: 28 } } },
    { id: 'b', name: 'Вектор', source: { ...source, method: 'hours', days: [1, 3], hours: 2,
      amount: 50000, fullRateSalary: 50000, leaveYears: { 2027: 0, 2028: 14 } } },
  ],
  periods: [{
    id: 'summer', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned',
    sourceIds: ['a', 'b'], policies: { a: 'paidLeave', b: 'prorate' },
  }],
};
const seed = `T='${date}';S=migrate(${JSON.stringify(state)});
S.seenVer=APP_VER;dayTick=function(){};
tab='plan';itab='vac';ptab='m';render();`;
module.exports = { seed };
