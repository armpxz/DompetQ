const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('../app/src/main/assets/index.html', 'utf8');

const seed = {
  initialBalance: 1000000,
  categories: [
    {id:"exp-makanan",name:"Makanan",type:"expense",icon:"🍔",color:"#e07b39"},
    {id:"exp-transportasi",name:"Transportasi",type:"expense",icon:"🚗",color:"#3b82c4"},
    {id:"exp-belanja",name:"Belanja",type:"expense",icon:"🛒",color:"#8b5cc7"},
    {id:"exp-lainnya",name:"Lainnya",type:"expense",icon:"📦",color:"#666666"},
    {id:"inc-gaji",name:"Gaji",type:"income",icon:"💼",color:"#0e7a5f"},
    {id:"inc-lainnya",name:"Lainnya",type:"income",icon:"💰",color:"#666666"}],
  transactions: [
    {id:"t1",type:"income",amount:5000000,categoryId:"inc-gaji",date:"2026-12-01",note:"Gaji Desember",createdAt:1},
    {id:"t2",type:"expense",amount:75000,categoryId:"exp-makanan",date:"2026-12-15",note:"Makan siang",createdAt:2},
    {id:"t3",type:"expense",amount:450000,categoryId:"exp-transportasi",date:"2026-12-10",note:"Bensin",createdAt:3},
    {id:"t4",type:"expense",amount:320000,categoryId:"exp-belanja",date:"2026-12-12",note:"Belanja bulanan",createdAt:4}],
  budgets: {"2026-12": {"exp-makanan": 500000, "exp-transportasi": 600000}}
};

function makeDom(withSeed, seedObj) {
  return new JSDOM(html, {
    url: 'https://localhost/index.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.confirm = () => true;
      window.scrollTo = () => {};
      if (withSeed) window.localStorage.setItem('dompetq_v1', JSON.stringify(seedObj || seed));
    }
  });
}

let fails = 0;
function check(name, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (extra ? ' -> ' + extra : ''));
  if (!cond) fails++;
}

// --- dengan data contoh, bulan berjalan Desember 2026 diasumsikan dari tanggal sistem ---
const dom = makeDom(true);
const d = dom.window.document;
const monthLabel = d.getElementById('monthLabel').textContent;
console.log('Bulan tampil:', monthLabel);
check('saldo = 1jt + 5jt - 845rb = Rp5.155.000',
  d.getElementById('balanceNow').textContent === 'Rp5.155.000',
  d.getElementById('balanceNow').textContent);
if (monthLabel.includes('Desember')) {
  check('pemasukan bulan ini Rp5.000.000', d.getElementById('incomeMonth').textContent === 'Rp5.000.000', d.getElementById('incomeMonth').textContent);
  check('pengeluaran bulan ini Rp845.000', d.getElementById('expenseMonth').textContent === 'Rp845.000', d.getElementById('expenseMonth').textContent);
  check('donut tampil', d.querySelector('#donutBox svg') !== null);
  check('grafik batang 6 kolom', d.querySelectorAll('#barBox .bar-col').length === 6);
  check('budget transportasi 75%', d.getElementById('budgetSummary').textContent.includes('75%'));
  check('transaksi terbaru 4 baris', d.querySelectorAll('#recentTx .tx').length === 4);
}

// --- tambah transaksi lewat form ---
d.getElementById('fabAdd').click();
check('sheet transaksi terbuka', d.getElementById('txSheet').classList.contains('open'));
d.getElementById('txAmount').value = '25000';
d.getElementById('txNote').value = 'Kopi';
d.getElementById('txSaveBtn').click();
let saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('transaksi baru tersimpan (5 total)', saved.transactions.length === 5, String(saved.transactions.length));
check('catatan kopi ada', saved.transactions.some(t => t.note === 'Kopi' && t.amount === 25000));

// --- atur budget lewat UI ---
const budgetRow = d.querySelector('#budgetList [data-budget-cat="exp-belanja"]');
check('baris budget belanja ada', !!budgetRow);
budgetRow.click();
d.getElementById('budgetAmount').value = '400000';
d.getElementById('budgetSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
const mk = Object.keys(saved.budgets).find(k => saved.budgets[k]['exp-belanja'] === 400000);
check('budget belanja tersimpan', !!mk, JSON.stringify(saved.budgets));

// --- tambah kategori ---
d.getElementById('addCategoryBtn').click();
d.getElementById('catName').value = 'Kopi & Cafe';
d.getElementById('catSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('kategori baru tersimpan', saved.categories.some(c => c.name === 'Kopi & Cafe'));

// --- hapus transaksi ---
const firstTx = d.querySelector('#recentTx .tx');
firstTx.click();
check('tombol hapus tampil saat edit', d.getElementById('txDeleteBtn').style.display !== 'none');
const before = JSON.parse(dom.window.localStorage.getItem('dompetq_v1')).transactions.length;
d.getElementById('txDeleteBtn').click();
check('dialog konfirmasi tampil', d.getElementById('confirmOverlay').classList.contains('open'));
d.getElementById('confirmOkBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('transaksi terhapus', saved.transactions.length === before - 1);

// --- target tabungan ---
check('navigasi bawah 6 tab', d.querySelectorAll('nav.bottom button').length === 6,
  String(d.querySelectorAll('nav.bottom button').length));
check('seed lama tanpa savingsGoals termigrasi', Array.isArray(saved.savingsGoals));
check('ringkasan target terdekat tampil', !!d.getElementById('savingsSummary'));
const balanceBeforeGoal = d.getElementById('balanceNow').textContent;
d.querySelector('nav.bottom button[data-view="tabungan"]').click();
check('view tabungan aktif', d.getElementById('view-tabungan').classList.contains('active'));
d.getElementById('fabAdd').click();
check('tombol + di tab Tabungan membuka form target', d.getElementById('goalSheet').classList.contains('open'));
const deadline = new Date(Date.now() + 180*86400000).toISOString().slice(0,10);
d.getElementById('goalName').value = 'Motor baru';
d.getElementById('goalTarget').value = '20000000';
d.getElementById('goalInitial').value = '5000000';
d.getElementById('goalDeadline').value = deadline;
d.getElementById('goalSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('target tabungan tersimpan', saved.savingsGoals.length === 1 && saved.savingsGoals[0].name === 'Motor baru');
check('setoran awal tercatat', saved.savingsGoals[0].contributions.length === 1 &&
  saved.savingsGoals[0].contributions[0].amount === 5000000);
check('progres 25% dan sisa Rp15.000.000',
  d.getElementById('savingsList').textContent.includes('25%') &&
  d.getElementById('savingsList').textContent.includes('Sisa Rp15.000.000'),
  d.getElementById('savingsList').textContent.slice(0,200));
check('saran sisihan per bulan tampil',
  d.getElementById('savingsList').textContent.includes('Sisihkan ±Rp2.500.000/bulan'));
check('total terkumpul Rp5.000.000', d.getElementById('savingsTotal').textContent === 'Rp5.000.000',
  d.getElementById('savingsTotal').textContent);
check('target terdekat di Ringkasan', d.getElementById('savingsSummary').textContent.includes('Motor baru'));
check('saldo utama tidak berubah oleh tabungan',
  d.getElementById('balanceNow').textContent === balanceBeforeGoal,
  balanceBeforeGoal + ' -> ' + d.getElementById('balanceNow').textContent);

// setor
d.querySelector('[data-goal-deposit]').click();
d.getElementById('contribAmount').value = '250000';
d.getElementById('contribAmount').dispatchEvent(new dom.window.Event('input'));
check('pratinjau setelah setor', d.getElementById('contribPreview').textContent.includes('Rp5.250.000'),
  d.getElementById('contribPreview').textContent);
d.getElementById('contribSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('setoran tersimpan', saved.savingsGoals[0].contributions.length === 2);
check('progres naik ke 26%', d.getElementById('savingsList').textContent.includes('26%'));

// tarik melebihi terkumpul ditolak, lalu tarik valid
d.querySelector('[data-goal-withdraw]').click();
d.getElementById('contribAmount').value = '99999999';
d.getElementById('contribSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('penarikan melebihi terkumpul ditolak', saved.savingsGoals[0].contributions.length === 2 &&
  d.getElementById('toast').textContent.includes('melebihi'));
d.getElementById('contribAmount').value = '250000';
d.getElementById('contribSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('penarikan valid tersimpan', saved.savingsGoals[0].contributions.length === 3 &&
  d.getElementById('savingsTotal').textContent === 'Rp5.000.000');

// riwayat + hapus catatan penarikan
d.querySelector('[data-goal-history]').click();
check('riwayat 3 catatan', d.querySelectorAll('#historyList .history-row').length === 3,
  String(d.querySelectorAll('#historyList .history-row').length));
const withdrawRow = Array.from(d.querySelectorAll('#historyList .history-row'))
  .find(r => r.textContent.includes('−Rp250.000'));
withdrawRow.querySelector('[data-del-contrib]').click();
d.getElementById('confirmOkBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('catatan riwayat terhapus, terkumpul kembali Rp5.250.000',
  saved.savingsGoals[0].contributions.length === 2 &&
  d.getElementById('savingsTotal').textContent === 'Rp5.250.000');
d.getElementById('historyCloseBtn').click();

// edit target lalu capai
d.querySelector('[data-goal-edit]').click();
check('form edit target terisi', d.getElementById('goalName').value === 'Motor baru');
d.getElementById('goalTarget').value = '10000000';
d.getElementById('goalSaveBtn').click();
check('progres setelah edit target 53%', d.getElementById('savingsList').textContent.includes('53%'));
d.querySelector('[data-goal-deposit]').click();
d.getElementById('contribAmount').value = '4750000';
d.getElementById('contribSaveBtn').click();
check('lencana Tercapai tampil', d.getElementById('savingsList').textContent.includes('Tercapai'));
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('data tabungan ikut backup JSON', JSON.stringify(saved).includes('savingsGoals') &&
  saved.savingsGoals[0].contributions.length === 3);

// --- pembaruan dalam aplikasi (bridge Android tiruan) ---
check('compareVersion 1.10.0 > 1.9.9', d.defaultView.compareVersion('1.10.0','1.9.9') > 0);
check('compareVersion v1.1.0 = 1.1.0', d.defaultView.compareVersion('v1.1.0','1.1.0') === 0);
check('compareVersion 1.0.1 < 1.1.0', d.defaultView.compareVersion('1.0.1','1.1.0') < 0);
let checkCalls = 0;
let downloadArgs = null;
dom.window.AndroidBridge = {
  checkForUpdate() { checkCalls++; },
  downloadAndInstallUpdate(url, version, size) { downloadArgs = [url, version, size]; }
};
d.getElementById('checkUpdateBtn').click();
check('cek pembaruan memanggil bridge, bukan browser', checkCalls === 1);
check('status memeriksa tampil',
  d.getElementById('updateStatus').textContent.includes('Memeriksa pembaruan'));
dom.window.onUpdateCheckResult(JSON.stringify({
  status: 'update_available', currentVersion: '1.2.0', latestVersion: '1.2.0',
  releaseName: 'DompetQ v1.2.0', notes: 'Fitur <b>baru</b> & aman',
  size: 123456,
  downloadUrl: 'https://github.com/armpxz/DompetQ/releases/download/v1.2.0/DompetQ.apk'
}));
check('panel update tersedia tampil',
  d.getElementById('updateStatus').textContent.includes('Pembaruan tersedia: versi 1.2.0'),
  d.getElementById('updateStatus').textContent);
check('ukuran file update tampil',
  d.getElementById('updateMeta').textContent.includes('120,6 KB'),
  d.getElementById('updateMeta').textContent);
check('catatan rilis tampil sebagai teks aman (HTML tidak dieksekusi)',
  d.getElementById('updateNotes').textContent.includes('Fitur <b>baru</b> & aman') &&
  d.getElementById('updateNotes').querySelector('b') === null);
check('tombol unduh & install tampil',
  d.getElementById('updateDownloadBtn').style.display === 'block');
d.getElementById('updateDownloadBtn').click();
check('unduh memanggil bridge dengan URL, versi, ukuran',
  downloadArgs !== null && downloadArgs[1] === '1.2.0' && downloadArgs[2] === 123456 &&
  downloadArgs[0].endsWith('/DompetQ.apk'),
  JSON.stringify(downloadArgs));
dom.window.onUpdateDownloadProgress(42);
check('progress unduhan 42% tampil',
  d.getElementById('updateStatus').textContent.includes('42%') &&
  d.getElementById('updateProgressBar').style.width === '42%');
dom.window.onUpdateDownloadError('Koneksi terputus');
check('error unduhan tampil dan tombol unduh aktif lagi',
  d.getElementById('updateStatus').textContent.includes('Gagal mengunduh') &&
  d.getElementById('updateDownloadBtn').disabled === false);
dom.window.onUpdateCheckResult(JSON.stringify({
  status: 'up_to_date', currentVersion: '1.2.0', latestVersion: '1.2.0'
}));
check('status sudah versi terbaru tampil',
  d.getElementById('updateStatus').textContent.includes('Sudah versi terbaru (1.2.0)'));
dom.window.onUpdateCheckResult(JSON.stringify({
  status: 'error', currentVersion: '1.2.0', message: 'Tidak ada koneksi internet.'
}));
check('error cek pembaruan tampil dengan tombol coba lagi',
  d.getElementById('updateStatus').textContent.includes('Gagal memeriksa') &&
  d.getElementById('updateRetryBtn').style.display === 'block');
delete dom.window.AndroidBridge;
d.getElementById('checkUpdateBtn').click();
check('tanpa bridge Android tampil pesan fallback + tombol release',
  d.getElementById('updateStatus').textContent.includes('hanya tersedia di aplikasi Android') &&
  d.getElementById('updateOpenReleaseBtn').style.display === 'block');


// --- notifikasi: saklar & payload sinkronisasi ke native ---
check('notifikasi: saklar utama & rincian tampil di Pengaturan',
  !!d.getElementById('notifMasterSwitch') && !!d.getElementById('notifUpdateSwitch') &&
  !!d.getElementById('notifBudgetSwitch') && !!d.getElementById('notifSavingsSwitch'));
check('notifikasi: default semua aktif',
  d.getElementById('notifMasterSwitch').classList.contains('on') &&
  d.getElementById('notifUpdateSwitch').classList.contains('on') &&
  d.getElementById('notifBudgetSwitch').classList.contains('on') &&
  d.getElementById('notifSavingsSwitch').classList.contains('on'));
let syncPayloads = [];
let permissionRequests = 0;
dom.window.AndroidBridge = {
  syncNotificationData(json) { syncPayloads.push(JSON.parse(json)); },
  notificationPermissionStatus() { return 'not_asked'; },
  requestNotificationPermission() { permissionRequests++; },
  openAppSettings() {}
};
dom.window.syncNotificationData();
let payload = syncPayloads[syncPayloads.length - 1];
check('notifikasi: payload sync memuat bahasa & saklar',
  payload.language === 'id' && payload.notifications.master === true &&
  payload.notifications.update === true && payload.notifications.budget === true &&
  payload.notifications.savings === true, JSON.stringify(payload.notifications));
check('notifikasi: payload sync memuat budget bulan berjalan',
  Array.isArray(payload.budgets) && typeof payload.month === 'string' &&
  payload.budgets.every(b => typeof b.limit === 'number' && typeof b.used === 'number'),
  JSON.stringify(payload.budgets));
check('notifikasi: payload sync memuat target tabungan',
  Array.isArray(payload.goals) && payload.goals.length === 1 &&
  payload.goals[0].name === 'Motor baru' && payload.goals[0].collected === 10000000 &&
  payload.goals[0].target === 10000000, JSON.stringify(payload.goals));
// matikan saklar budget: tersimpan, payload ikut berubah, tanpa minta izin
d.getElementById('notifBudgetSwitch').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('notifikasi: saklar budget mati tersimpan',
  saved.settings.notifications.budget === false);
payload = syncPayloads[syncPayloads.length - 1];
check('notifikasi: payload sync mencerminkan saklar budget mati',
  payload.notifications.budget === false);
check('notifikasi: mematikan saklar tidak meminta izin', permissionRequests === 0);
// hidupkan lagi: izin diminta karena status belum diberikan
d.getElementById('notifBudgetSwitch').click();
saved = JSON.parse(dom.window.localStorage.getItem('dompetq_v1'));
check('notifikasi: saklar budget hidup lagi & izin diminta',
  saved.settings.notifications.budget === true && permissionRequests === 1,
  'requests=' + permissionRequests);
// saklar utama mati mengaburkan saklar rincian
d.getElementById('notifMasterSwitch').click();
check('notifikasi: saklar utama mati tersimpan & rincian redup',
  JSON.parse(dom.window.localStorage.getItem('dompetq_v1')).settings.notifications.master === false &&
  d.getElementById('notifUpdateSwitch').style.opacity === '0.4');
d.getElementById('notifMasterSwitch').click();
check('notifikasi: saklar utama hidup lagi',
  JSON.parse(dom.window.localStorage.getItem('dompetq_v1')).settings.notifications.master === true);
// status izin tampil & tombol izinkan bekerja
dom.window.refreshNotificationPermission();
check('notifikasi: status izin belum diberikan tampil',
  d.getElementById('notifPermissionStatus').textContent.includes('belum diberikan') &&
  d.getElementById('notifPermissionBtn').style.display === 'block');
const beforeBtn = permissionRequests;
d.getElementById('notifPermissionBtn').click();
check('notifikasi: tombol izinkan meminta izin', permissionRequests === beforeBtn + 1);
delete dom.window.AndroidBridge;
dom.window.refreshNotificationPermission();
check('notifikasi: tanpa bridge tampil pesan khusus Android',
  d.getElementById('notifPermissionStatus').textContent.includes('hanya tersedia di aplikasi Android'));

// --- bahasa Inggris: nama DompetQ & versi 1.2.0 tidak berubah ---
const seedEn = JSON.parse(JSON.stringify(seed));
seedEn.settings = {theme:'system', textSize:'normal', hideBalance:false, compactAmount:false, language:'en'};
seedEn.savingsGoals = [{id:'g1', name:'Emergency', target:1000000, deadline:'', icon:'🎯', color:'#0e7a5f',
  createdAt:1, contributions:[{id:'c1', type:'deposit', amount:250000, date:'2026-12-01', note:'', createdAt:1}]}];
const domEn = makeDom(true, seedEn);
const dEn = domEn.window.document;
check('EN: tab Savings', dEn.querySelector('nav.bottom button[data-view="tabungan"]').textContent.includes('Savings'),
  dEn.querySelector('nav.bottom button[data-view="tabungan"]').textContent);
check('EN: nama tetap DompetQ', dEn.querySelector('header h1').textContent.includes('DompetQ'));
check('EN: versi Version 1.2.0', dEn.body.textContent.includes('Version 1.2.0'));
check('EN: target dari backup tampil 25%', dEn.getElementById('savingsList').textContent.includes('25%'));


// --- keadaan kosong awal ---
const dom2 = makeDom(false);
const d2 = dom2.window.document;
check('kosong: saldo Rp0', d2.getElementById('balanceNow').textContent === 'Rp0', d2.getElementById('balanceNow').textContent);
check('kosong: kategori bawaan tampil', d2.querySelectorAll('#catExpenseList .cat-row').length === 8,
  String(d2.querySelectorAll('#catExpenseList .cat-row').length));
check('kosong: pesan belum ada transaksi', d2.getElementById('recentTx').textContent.includes('Belum ada transaksi'));

// --- restore backup JSON versi lama (belum ada target tabungan) ---
(async function(){
  const oldBackup = {
    initialBalance: 500000,
    categories: seed.categories,
    transactions: seed.transactions,
    budgets: seed.budgets,
    settings: {theme:'system', textSize:'normal', hideBalance:false, compactAmount:false, language:'id'}
    // tidak ada savingsGoals: format backup versi lama
  };
  const file = new dom2.window.File([JSON.stringify(oldBackup)], 'backup-lama.json',
    {type:'application/json'});
  const input = d2.getElementById('importFileInput');
  Object.defineProperty(input, 'files', {value:[file], configurable:true});
  input.dispatchEvent(new dom2.window.Event('change'));
  await new Promise(r => setTimeout(r, 300));
  check('restore backup lama: dialog konfirmasi tampil',
    d2.getElementById('confirmOverlay').classList.contains('open'));
  d2.getElementById('confirmOkBtn').click();
  const restored = JSON.parse(dom2.window.localStorage.getItem('dompetq_v1'));
  check('restore backup lama: transaksi pulih', restored.transactions.length === seed.transactions.length,
    String(restored.transactions.length));
  check('restore backup lama: tabungan default kosong',
    Array.isArray(restored.savingsGoals) && restored.savingsGoals.length === 0,
    JSON.stringify(restored.savingsGoals));
  check('restore backup lama: saldo tampil Rp4.655.000',
    d2.getElementById('balanceNow').textContent === 'Rp4.655.000',
    d2.getElementById('balanceNow').textContent);
  check('restore backup lama: tab Tabungan kosong tampil',
    d2.getElementById('savingsList').textContent.includes('Belum ada target tabungan'));


  // --- terjemahan label dinamis ringkasan: surplus & defisit di 6 bahasa ---
  const nowD = new Date();
  const mkNow = nowD.getFullYear() + '-' + String(nowD.getMonth()+1).padStart(2,'0');
  const todayIso = mkNow + '-' + String(nowD.getDate()).padStart(2,'0');
  function langSeed(lang, expenseAmount) {
    return {
      initialBalance: 0,
      categories: seed.categories,
      transactions: [
        {id:'li',type:'income',amount:5000000,categoryId:'inc-gaji',date:todayIso,note:'',createdAt:1},
        {id:'le1',type:'expense',amount:750000,categoryId:'exp-makanan',date:todayIso,note:'',createdAt:2},
        {id:'le2',type:'expense',amount:expenseAmount,categoryId:'exp-transportasi',date:todayIso,note:'',createdAt:3}],
      budgets: {[mkNow]: {'exp-makanan': 500000, 'exp-transportasi': 600000}},
      savingsGoals: [],
      settings: {theme:'system', textSize:'normal', hideBalance:false, compactAmount:false, language:lang}
    };
  }
  const surplusLabel = {
    id:'Surplus bulan ini: ', en:'Surplus this month: ', ms:'Lebihan bulan ini: ',
    es:'Superávit de este mes: ', zh:'本月盈余：', ja:'今月の黒字：'};
  const deficitLabel = {
    id:'Defisit bulan ini: ', en:'Deficit this month: ', ms:'Defisit bulan ini: ',
    es:'Déficit de este mes: ', zh:'本月赤字：', ja:'今月の赤字：'};
  for (const lang of Object.keys(surplusLabel)) {
    // surplus: 5jt - (750rb + 540rb) > 0; budget makanan lewat, transportasi 90% (mendekati batas)
    const domS = makeDom(true, langSeed(lang, 540000));
    const dS = domS.window.document;
    check(lang + ': label surplus terjemah',
      dS.getElementById('surplusMonth').textContent.startsWith(surplusLabel[lang]),
      dS.getElementById('surplusMonth').textContent);
    // defisit: 5jt - (750rb + 6jt) < 0
    const domD = makeDom(true, langSeed(lang, 6000000));
    const dD = domD.window.document;
    check(lang + ': label defisit terjemah',
      dD.getElementById('surplusMonth').textContent.startsWith(deficitLabel[lang]),
      dD.getElementById('surplusMonth').textContent);
    if (lang === 'en' || lang === 'zh') {
      const budgetTxt = dS.getElementById('budgetSummary').textContent;
      const overTxt = lang === 'en' ? 'Over budget' : '超出预算';
      const nearTxt = lang === 'en' ? 'Near the limit' : '接近上限';
      const totalTxt = lang === 'en' ? 'Total' : '总计';
      check(lang + ': status budget lewat/mendekati terjemah',
        budgetTxt.includes(overTxt) && budgetTxt.includes(nearTxt), budgetTxt.slice(0,240));
      check(lang + ': total donut terjemah',
        dS.getElementById('donutBox').textContent.includes(totalTxt),
        dS.getElementById('donutBox').textContent.slice(0,120));
      check(lang + ': label statis ringkasan terjemah',
        !dS.getElementById('view-ringkasan').textContent.includes('Saldo saat ini'));
    }
    if (lang === 'en') {
      // render ulang menulis label Indonesia lagi; observer harus menerjemahkan kembali
      domS.window.render();
      await new Promise(r => setTimeout(r, 120));
      check('en: label surplus tetap Inggris setelah render ulang',
        dS.getElementById('surplusMonth').textContent.startsWith('Surplus this month: '),
        dS.getElementById('surplusMonth').textContent);
    }
  }

  console.log(fails === 0 ? '\nSEMUA TES LULUS' : '\n' + fails + ' TES GAGAL');
  process.exit(fails ? 1 : 0);
})();

