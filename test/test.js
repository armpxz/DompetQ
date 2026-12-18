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

function makeDom(withSeed, seedObj, bridgeObj) {
  return new JSDOM(html, {
    url: 'https://localhost/index.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.confirm = () => true;
      window.scrollTo = () => {};
      if (bridgeObj) window.AndroidBridge = bridgeObj;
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

// --- v1.6.1: titik ribuan di input nominal ---
(function(){
  const domAmt = makeDom(true);
  const dAmt = domAmt.window.document;
  const typeAmt = (id, v) => {
    const el = dAmt.getElementById(id);
    el.value = v;
    el.dispatchEvent(new domAmt.window.Event('input'));
    return el.value;
  };
  check('nominal: saldo awal tampil 1.000.000',
    dAmt.getElementById('initialBalanceInput').value === '1.000.000',
    dAmt.getElementById('initialBalanceInput').value);
  dAmt.getElementById('fabAdd').click();
  check('nominal: ketik 50000 tampil 50.000', typeAmt('txAmount','50000') === '50.000');
  check('nominal: ketik 1234567 tampil 1.234.567', typeAmt('txAmount','1234567') === '1.234.567');
  check('nominal: desimal koma tetap tampil 1.500,50', typeAmt('txAmount','1500,50') === '1.500,50');
  typeAmt('txAmount','50000');
  dAmt.getElementById('txNote').value = 'Tes titik';
  dAmt.getElementById('txSaveBtn').click();
  const savedAmt = JSON.parse(domAmt.window.localStorage.getItem('dompetq_v1'));
  check('nominal: tersimpan sebagai angka 50000 tanpa titik',
    savedAmt.transactions.some(t => t.note === 'Tes titik' && t.amount === 50000));
  const rowAmt = Array.from(dAmt.querySelectorAll('#recentTx .tx'))
    .find(r => r.textContent.includes('Tes titik'));
  rowAmt.click();
  check('nominal: form ubah transaksi tampil 50.000',
    dAmt.getElementById('txAmount').value === '50.000',
    dAmt.getElementById('txAmount').value);
  dAmt.getElementById('txCancelBtn').click();
  const budgetRowAmt = dAmt.querySelector('#budgetList [data-budget-cat="exp-makanan"]');
  budgetRowAmt.click();
  check('nominal: form budget tampil 500.000',
    dAmt.getElementById('budgetAmount').value === '500.000',
    dAmt.getElementById('budgetAmount').value);
  check('nominal: budget ketik 750000 tampil 750.000',
    typeAmt('budgetAmount','750000') === '750.000');
  dAmt.getElementById('budgetSaveBtn').click();
  const savedBudgetAmt = JSON.parse(domAmt.window.localStorage.getItem('dompetq_v1'));
  check('nominal: budget tersimpan 750000',
    Object.values(savedBudgetAmt.budgets).some(b => b['exp-makanan'] === 750000));
  dAmt.querySelector('nav.bottom button[data-view="tabungan"]').click();
  dAmt.getElementById('fabAdd').click();
  dAmt.getElementById('goalName').value = 'Tes nominal';
  check('nominal: target ketik 20000000 tampil 20.000.000',
    typeAmt('goalTarget','20000000') === '20.000.000');
  check('nominal: sudah terkumpul ketik 50000 tampil 50.000',
    typeAmt('goalInitial','50000') === '50.000');
  dAmt.getElementById('goalSaveBtn').click();
  dAmt.querySelector('[data-goal-deposit]').click();
  check('nominal: setor ketik 250000 tampil 250.000',
    typeAmt('contribAmount','250000') === '250.000');
  check('nominal: pratinjau setor membaca 250.000 sebagai 250000',
    dAmt.getElementById('contribPreview').textContent.includes('Rp300.000'),
    dAmt.getElementById('contribPreview').textContent);
  dAmt.getElementById('contribSaveBtn').click();
  const savedGoalAmt = JSON.parse(domAmt.window.localStorage.getItem('dompetq_v1'));
  check('nominal: setoran tersimpan 250000',
    savedGoalAmt.savingsGoals[0].contributions.some(c => c.amount === 250000));
  // bahasa Inggris: pemisah ribuan koma
  const seedAmtEn = JSON.parse(JSON.stringify(seed));
  seedAmtEn.settings = {theme:'system',currency:'USD',textSize:'normal',
    hideBalance:false,compactAmount:false,language:'en'};
  const domAmtEn = makeDom(true, seedAmtEn);
  const dAmtEn = domAmtEn.window.document;
  const txEn = dAmtEn.getElementById('txAmount');
  txEn.value = '50000';
  txEn.dispatchEvent(new domAmtEn.window.Event('input'));
  check('nominal EN: ketik 50000 tampil 50,000', txEn.value === '50,000', txEn.value);
})();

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
  status: 'update_available', currentVersion: '1.3.0', latestVersion: '1.3.0',
  releaseName: 'DompetQ v1.3.0', notes: 'Fitur <b>baru</b> & aman',
  size: 123456,
  downloadUrl: 'https://github.com/armpxz/DompetQ/releases/download/v1.3.0/DompetQ.apk'
}));
check('panel update tersedia tampil',
  d.getElementById('updateStatus').textContent.includes('Pembaruan tersedia: versi 1.3.0'),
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
  downloadArgs !== null && downloadArgs[1] === '1.3.0' && downloadArgs[2] === 123456 &&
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
  status: 'up_to_date', currentVersion: '1.3.0', latestVersion: '1.3.0'
}));
check('status sudah versi terbaru tampil',
  d.getElementById('updateStatus').textContent.includes('Sudah versi terbaru (1.3.0)'));
dom.window.onUpdateCheckResult(JSON.stringify({
  status: 'error', currentVersion: '1.3.0', message: 'Tidak ada koneksi internet.'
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

// --- bahasa Inggris: nama DompetQ & versi 1.7.2 tidak berubah ---
const seedEn = JSON.parse(JSON.stringify(seed));
seedEn.settings = {theme:'system', textSize:'normal', hideBalance:false, compactAmount:false, language:'en'};
seedEn.savingsGoals = [{id:'g1', name:'Emergency', target:1000000, deadline:'', icon:'🎯', color:'#0e7a5f',
  createdAt:1, contributions:[{id:'c1', type:'deposit', amount:250000, date:'2026-12-01', note:'', createdAt:1}]}];
const domEn = makeDom(true, seedEn);
const dEn = domEn.window.document;
check('EN: tab Savings', dEn.querySelector('nav.bottom button[data-view="tabungan"]').textContent.includes('Savings'),
  dEn.querySelector('nav.bottom button[data-view="tabungan"]').textContent);
check('EN: nama tetap DompetQ', dEn.querySelector('header h1').textContent.includes('DompetQ'));
check('EN: versi Version 1.7.2', dEn.body.textContent.includes('Version 1.7.2'));
check('EN: target dari backup tampil 25%', dEn.getElementById('savingsList').textContent.includes('25%'));



// --- widget layar utama: payload sync & aksi peluncuran ---
(function(){
  const nowW = new Date();
  const mkW = nowW.getFullYear() + '-' + String(nowW.getMonth()+1).padStart(2,'0');
  const todayW = mkW + '-' + String(nowW.getDate()).padStart(2,'0');
  function widgetSeed(lang, hide) {
    return {
      initialBalance: 1000000,
      categories: seed.categories,
      transactions: [
        {id:'w1',type:'income',amount:5000000,categoryId:'inc-gaji',date:todayW,note:'',createdAt:1},
        {id:'w2',type:'expense',amount:75000,categoryId:'exp-makanan',date:todayW,note:'',createdAt:2},
        {id:'w3',type:'expense',amount:540000,categoryId:'exp-transportasi',date:todayW,note:'',createdAt:3}],
      budgets: {[mkW]: {'exp-makanan': 500000, 'exp-transportasi': 600000}},
      savingsGoals: [
        {id:'wg1',name:'Motor baru',target:20000000,deadline:'',icon:'🏍️',color:'#0e7a5f',
         createdAt:1,contributions:[{id:'wc1',type:'deposit',amount:5000000,date:todayW,note:'',createdAt:1}]},
        {id:'wg2',name:'Dana darurat',target:1000000,deadline:'',icon:'🎯',color:'#0e7a5f',
         createdAt:2,contributions:[{id:'wc2',type:'deposit',amount:1000000,date:todayW,note:'',createdAt:2}]}],
      settings: {theme:'dark',textSize:'normal',hideBalance:!!hide,compactAmount:false,
        language:lang,notifPermissionAsked:true,
        notifications:{master:true,update:true,budget:true,savings:true}}
    };
  }
  let widgetPayloads = [];
  const widgetBridge = {
    syncNotificationData(json) { widgetPayloads.push(JSON.parse(json)); },
    notificationPermissionStatus() { return 'granted'; },
    requestNotificationPermission() {}, openAppSettings() {}
  };
  const domW = makeDom(true, widgetSeed('en', false), widgetBridge);
  const dW = domW.window.document;
  const wp = widgetPayloads[widgetPayloads.length - 1].widget;
  check('widget: payload ada & bahasa/tema ikut', !!wp && wp.language === 'en' && wp.theme === 'dark',
    JSON.stringify(wp).slice(0,200));
  check('widget: saldo Rp5,385,000 (pemisah Inggris)', wp.balanceText === 'Rp5,385,000', wp.balanceText);
  check('widget: pemasukan/pengeluaran/surplus bulan ini',
    wp.incomeText === 'Rp5,000,000' && wp.expenseText === 'Rp615,000' &&
    wp.surplusText === 'Rp4,385,000' && wp.surplusPositive === true,
    wp.incomeText + '/' + wp.expenseText + '/' + wp.surplusText);
  check('widget: budget terdekat habis = Transportasi 90% sisa Rp60.000',
    wp.budget.has === true && wp.budget.percent === 90 &&
    wp.budget.remainingText === 'Rp60,000' &&
    wp.budget.totalRemainingText === 'Rp485,000',
    JSON.stringify(wp.budget));
  check('widget: target terdekat aktif Motor baru 25%',
    wp.goal.has === true && wp.goal.name === 'Motor baru' && wp.goal.percent === 25 &&
    wp.goal.collectedText === 'Rp5,000,000' && wp.goal.remainingText === 'Rp15,000,000',
    JSON.stringify(wp.goal));
  // aksi peluncuran dari widget
  domW.window.handleLaunchAction('add_income');
  check('widget: + Masuk membuka form pemasukan',
    dW.getElementById('txSheet').classList.contains('open') &&
    dW.getElementById('typeInBtn').className === 'active-in');
  domW.window.handleLaunchAction('add_expense');
  check('widget: + Keluar membuka form pengeluaran',
    dW.getElementById('txSheet').classList.contains('open') &&
    dW.getElementById('typeOutBtn').className === 'active-out');
  domW.window.handleLaunchAction('budget');
  check('widget: ketuk budget membuka tab Budget',
    dW.getElementById('view-budget').classList.contains('active'));
  domW.window.handleLaunchAction('tabungan');
  check('widget: ketuk target membuka tab Tabungan',
    dW.getElementById('view-tabungan').classList.contains('active'));
  domW.window.handleLaunchAction('ringkasan');
  check('widget: ketuk saldo membuka Ringkasan',
    dW.getElementById('view-ringkasan').classList.contains('active'));
  // sembunyikan saldo: semua nominal tersamar, angka asli tidak ada di payload widget
  widgetPayloads = [];
  makeDom(true, widgetSeed('id', true), widgetBridge);
  const wpHide = widgetPayloads[widgetPayloads.length - 1].widget;
  check('widget: sembunyikan saldo menyamarkan semua nominal',
    wpHide.hideBalance === true && wpHide.balanceText.includes('••') &&
    wpHide.incomeText.includes('••') && wpHide.budget.remainingText.includes('••') &&
    wpHide.goal.collectedText.includes('••') &&
    !JSON.stringify(wpHide).includes('5.385.000'),
    JSON.stringify(wpHide).slice(0,200));
  // bahasa lain ikut terkirim
  widgetPayloads = [];
  makeDom(true, widgetSeed('es', false), widgetBridge);
  check('widget: bahasa Spanyol terkirim',
    widgetPayloads[widgetPayloads.length - 1].widget.language === 'es');
  // keadaan kosong
  widgetPayloads = [];
  makeDom(false, null, widgetBridge);
  const wpEmpty = widgetPayloads[widgetPayloads.length - 1].widget;
  check('widget: keadaan kosong sopan (hasData false, tanpa budget/target)',
    wpEmpty.hasData === false && wpEmpty.balanceText === 'Rp0' &&
    wpEmpty.budget.has === false && wpEmpty.goal.has === false,
    JSON.stringify(wpEmpty).slice(0,200));
})();

// --- keadaan kosong awal ---
const dom2 = makeDom(false);
const d2 = dom2.window.document;
check('kosong: saldo Rp0', d2.getElementById('balanceNow').textContent === 'Rp0', d2.getElementById('balanceNow').textContent);
check('kosong: kategori bawaan tampil', d2.querySelectorAll('#catExpenseList .cat-row').length === 8,
  String(d2.querySelectorAll('#catExpenseList .cat-row').length));
check('kosong: pesan belum ada transaksi', d2.getElementById('recentTx').textContent.includes('Belum ada transaksi'));


// --- v1.5.1: tema, mata uang, bahasa kategori, tautan repo, privasi ---
(function(){
  function seedV150(lang, theme, currency, extra) {
    const s = JSON.parse(JSON.stringify(seed));
    s.savingsGoals = [{id:'g1',name:'Motor baru',target:20000000,deadline:'',icon:'🏍️',
      color:'#0e7a5f',createdAt:1,contributions:[{id:'c1',type:'deposit',amount:5000000,
      date:'2026-12-01',note:'',createdAt:1}]}];
    s.settings = Object.assign({theme:theme||'system',currency:currency||'IDR',
      textSize:'normal',hideBalance:false,compactAmount:false,language:lang||'id',
      notifPermissionAsked:true,compareRange:'6months',
      notifications:{master:true,update:true,budget:true,savings:true}}, extra||{});
    return s;
  }
  // tema: migrasi pilihan lama + semua tema baru
  const domLight = makeDom(true, seedV150('id','light'));
  check('tema: migrasi terang lama dipertahankan',
    domLight.window.document.documentElement.getAttribute('data-theme') === 'light' &&
    domLight.window.document.documentElement.getAttribute('data-theme-resolved') === 'light');
  const domDark = makeDom(true, seedV150('id','dark'));
  check('tema: migrasi gelap lama dipertahankan',
    domDark.window.document.documentElement.getAttribute('data-theme-resolved') === 'dark');
  const themeIds = ['system','light','dark','anime','sakura','cyberpunk','ocean','forest','sunset','galaxy'];
  const domTheme = makeDom(true, seedV150('id','system'));
  const dTheme = domTheme.window.document;
  check('tema: 10 pilihan dengan pratinjau', dTheme.querySelectorAll('[data-theme-opt]').length === 10 &&
    dTheme.querySelectorAll('.theme-preview').length === 10);
  let allThemesOk = true;
  themeIds.forEach(function(tid){
    dTheme.querySelector('[data-theme-opt="' + tid + '"]').click();
    const savedT = JSON.parse(domTheme.window.localStorage.getItem('dompetq_v1'));
    const resolved = dTheme.documentElement.getAttribute('data-theme-resolved');
    if(savedT.settings.theme !== tid) allThemesOk = false;
    if(tid !== 'system' && resolved !== tid) allThemesOk = false;
    if(!dTheme.querySelector('[data-theme-opt="' + tid + '"]').classList.contains('active')) allThemesOk = false;
  });
  check('tema: tiap tema diterapkan, aktif, dan tersimpan', allThemesOk);
  dTheme.querySelector('[data-theme-opt="anime"]').click();
  const themeSaved = JSON.parse(domTheme.window.localStorage.getItem('dompetq_v1'));
  const domTheme2 = makeDom(true, themeSaved);
  check('tema: Anime dipakai lagi saat buka ulang',
    domTheme2.window.document.documentElement.getAttribute('data-theme-resolved') === 'anime');
  const domThemeEn = makeDom(true, seedV150('en','galaxy','USD'));
  check('tema: nama Inggris tampil (Galaxy/Ocean)',
    domThemeEn.window.document.body.textContent.includes('Galaxy') &&
    domThemeEn.window.document.body.textContent.includes('Ocean'));
  const domThemeJa = makeDom(true, seedV150('ja','anime','JPY'));
  check('tema: nama Jepang tampil (銀河/アニメ)',
    domThemeJa.window.document.body.textContent.includes('銀河') &&
    domThemeJa.window.document.body.textContent.includes('アニメ'));

  // mata uang
  let curPayloads = [];
  const curBridge = { syncNotificationData(json){ curPayloads.push(JSON.parse(json)); },
    notificationPermissionStatus(){ return 'granted'; },
    requestNotificationPermission(){}, openAppSettings(){} };
  const domCur = makeDom(true, seedV150('id','light','IDR'), curBridge);
  const dCur = domCur.window.document;
  check('mata uang: 9 pilihan', dCur.querySelectorAll('[data-currency-opt]').length === 9);
  check('mata uang: IDR format lama Rp5.155.000',
    dCur.getElementById('balanceNow').textContent === 'Rp5.155.000',
    dCur.getElementById('balanceNow').textContent);
  const nominalBefore = JSON.parse(domCur.window.localStorage.getItem('dompetq_v1'))
    .transactions.reduce((a,t)=>a+t.amount,0);
  dCur.querySelector('[data-currency-opt="USD"]').click();
  check('mata uang: USD saldo $5.155.000,00 + label Jumlah ($)',
    dCur.getElementById('balanceNow').textContent === '$5.155.000,00' &&
    dCur.querySelector('label[for="txAmount"]').textContent === 'Jumlah ($)',
    dCur.getElementById('balanceNow').textContent + ' | ' +
    dCur.querySelector('label[for="txAmount"]').textContent);
  check('mata uang: budget & tabungan ikut USD',
    dCur.getElementById('budgetList').textContent.includes('$') &&
    dCur.getElementById('savingsList').textContent.includes('$15.000.000,00'));
  const wpCur = curPayloads[curPayloads.length-1];
  check('mata uang: payload widget/notifikasi USD terformat',
    wpCur.currency === 'USD' && wpCur.widget.currency === 'USD' &&
    wpCur.widget.balanceText === '$5.155.000,00' &&
    wpCur.budgets.every(b=>b.usedText.startsWith('$')) &&
    wpCur.goals[0].remainingText === '$15.000.000,00',
    JSON.stringify(wpCur.widget).slice(0,200));
  dCur.querySelector('[data-currency-opt="JPY"]').click();
  check('mata uang: JPY tanpa desimal ¥5.155.000',
    dCur.getElementById('balanceNow').textContent === '¥5.155.000',
    dCur.getElementById('balanceNow').textContent);
  dCur.querySelector('[data-currency-opt="MYR"]').click();
  check('mata uang: MYR RM5.155.000,00',
    dCur.getElementById('balanceNow').textContent === 'RM5.155.000,00',
    dCur.getElementById('balanceNow').textContent);
  const curSaved = JSON.parse(domCur.window.localStorage.getItem('dompetq_v1'));
  check('mata uang: nominal tersimpan tidak berubah (tanpa konversi)',
    curSaved.transactions.reduce((a,t)=>a+t.amount,0) === nominalBefore &&
    curSaved.settings.currency === 'MYR');
  const domCur2 = makeDom(true, curSaved);
  check('mata uang: pilihan dipakai saat buka ulang',
    domCur2.window.document.getElementById('balanceNow').textContent === 'RM5.155.000,00');
  const domCompact = makeDom(true, seedV150('id','light','USD',{compactAmount:true}));
  check('mata uang: ringkas USD memakai M ($5,2M)',
    domCompact.window.document.getElementById('balanceNow').textContent === '$5,2M',
    domCompact.window.document.getElementById('balanceNow').textContent);
  const seedNoCur = seedV150('id','light','IDR'); delete seedNoCur.settings.currency;
  const domNoCur = makeDom(true, seedNoCur);
  check('mata uang: data lama tanpa field mata uang bawaan IDR',
    domNoCur.window.document.getElementById('balanceNow').textContent.startsWith('Rp') &&
    domNoCur.window.document.querySelector('[data-currency-opt="IDR"]').classList.contains('active'));
  check('mata uang: nama Inggris & Jepang tampil',
    domThemeEn.window.document.body.textContent.includes('US Dollar') &&
    domThemeJa.window.document.body.textContent.includes('米ドル'));
  check('mata uang: catatan tanpa konversi tampil',
    dCur.body.textContent.includes('tidak dikonversi dengan kurs'));

  // bahasa: kategori bawaan di daftar + formulir, simpan tanpa ubah aman
  function catSeed(lang) {
    const s = seedV150(lang,'light','IDR');
    s.categories = [
      {id:'exp-makanan',name:'Makanan',type:'expense',icon:'🍔',color:'#e07b39'},
      {id:'exp-hiburan',name:'Hiburan',type:'expense',icon:'🎬',color:'#c74b7a'},
      {id:'exp-lainnya',name:'Lainnya',type:'expense',icon:'📦',color:'#666666'},
      {id:'inc-gaji',name:'Gaji',type:'income',icon:'💼',color:'#0e7a5f'},
      {id:'inc-bonus',name:'Bonus',type:'income',icon:'🎁',color:'#e0a800'},
      {id:'custom1',name:'Kopi & Cafe',type:'expense',icon:'☕',color:'#666666'}];
    s.transactions = [{id:'t2',type:'expense',amount:75000,categoryId:'exp-hiburan',
      date:'2026-12-15',note:'',createdAt:2}];
    s.budgets = {'2026-12':{'exp-hiburan':500000}};
    return s;
  }
  const domCatEn = makeDom(true, catSeed('en'));
  const dCatEn = domCatEn.window.document;
  check('bahasa EN: kategori bawaan terjemah di daftar (Entertainment)',
    dCatEn.querySelector('[data-cat="exp-hiburan"]').textContent.includes('Entertainment') &&
    !dCatEn.querySelector('[data-cat="exp-hiburan"]').textContent.includes('Hiburan'));
  dCatEn.querySelector('[data-cat="exp-hiburan"]').click();
  check('bahasa EN: formulir edit tampil Entertainment',
    dCatEn.getElementById('catName').value === 'Entertainment',
    dCatEn.getElementById('catName').value);
  dCatEn.getElementById('catSaveBtn').click();
  const catSaved = JSON.parse(domCatEn.window.localStorage.getItem('dompetq_v1'));
  const hib = catSaved.categories.find(c=>c.id==='exp-hiburan');
  check('bahasa EN: simpan tanpa ubah tidak menimpa nama tersimpan',
    hib.name === 'Hiburan' && hib.defaultKey === 'exp-hiburan', JSON.stringify(hib));
  catSaved.settings.language = 'id';
  const domCatId = makeDom(true, catSaved);
  domCatId.window.document.querySelector('[data-cat="exp-hiburan"]').click();
  check('bahasa ID: kembali Hiburan setelah simpan di EN',
    domCatId.window.document.getElementById('catName').value === 'Hiburan');
  check('bahasa EN: kategori kustom tidak diterjemahkan',
    dCatEn.querySelector('[data-cat="custom1"]').textContent.includes('Kopi & Cafe'));
  const domCatEs = makeDom(true, catSeed('es'));
  domCatEs.window.document.querySelector('[data-cat="exp-hiburan"]').click();
  check('bahasa ES: formulir Entretenimiento, tanpa terjemahan ganda',
    domCatEs.window.document.getElementById('catName').value === 'Entretenimiento' &&
    !domCatEs.window.document.getElementById('catSheet').textContent.includes('Editarar') &&
    !domCatEs.window.document.getElementById('view-pengaturan').textContent.includes('Sistemaa'));
  const domCatJa = makeDom(true, catSeed('ja'));
  domCatJa.window.document.querySelector('[data-cat="exp-hiburan"]').click();
  check('bahasa JA: formulir 娯楽 dan Bonus ボーナス',
    domCatJa.window.document.getElementById('catName').value === '娯楽' &&
    domCatJa.window.document.body.textContent.includes('ボーナス'));

  // tautan Aliffatur ke repo
  let openedUrl = '';
  const domLink = makeDom(true, seedV150('en','anime','USD'),
    { syncNotificationData(){}, notificationPermissionStatus(){return 'granted';},
      openUrl(url){ openedUrl = url; } });
  const link = domLink.window.document.getElementById('creditGithubLink');
  check('credit: Aliffatur tautan ke repo DompetQ',
    !!link && link.getAttribute('href') === 'https://github.com/armpxz/DompetQ' &&
    link.textContent === 'Aliffatur');
  link.click();
  check('credit: klik membuka repo lewat bridge',
    openedUrl === 'https://github.com/armpxz/DompetQ', openedUrl);

  // kebijakan privasi
  const domPriv = makeDom(true, seedV150('id','light','IDR'));
  const dPriv = domPriv.window.document;
  dPriv.getElementById('privacyBtn').click();
  check('privasi ID: sheet terbuka, tanggal & poin kunci ada',
    dPriv.getElementById('privacySheet').classList.contains('open') &&
    dPriv.getElementById('privacyBody').textContent.includes('18 Desember 2026') &&
    dPriv.getElementById('privacyBody').textContent.includes('secara lokal') &&
    dPriv.getElementById('privacyBody').textContent.includes('tidak memakai analitik') &&
    dPriv.getElementById('privacyBody').textContent.includes('Sinkron otomatis (opsional)') &&
    dPriv.getElementById('privacyBody').textContent.includes('repo GitHub privat') &&
    dPriv.getElementById('privacyBody').textContent.includes('https://github.com/armpxz/DompetQ'));
  const domPrivEn = makeDom(true, seedV150('en','light','USD'));
  const dPrivEn = domPrivEn.window.document;
  dPrivEn.getElementById('privacyBtn').click();
  check('privasi EN: Privacy Policy tanpa sisa Indonesia',
    dPrivEn.getElementById('privacyTitle').textContent === 'Privacy Policy' &&
    dPrivEn.getElementById('privacyBody').textContent.includes('December 18, 2026') &&
    dPrivEn.getElementById('privacyBody').textContent.includes('locally on this device') &&
    dPrivEn.getElementById('privacyBody').textContent.includes('Automatic sync (optional)') &&
    !dPrivEn.getElementById('privacyBody').textContent.includes('Terakhir diperbarui') &&
    !dPrivEn.getElementById('privacyBody').textContent.includes('Kebijakan'));
})();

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


  // --- izin notifikasi saat pertama kali dibuka ---
  function firstLaunchSeed() {
    const sd = JSON.parse(JSON.stringify(seed));
    sd.settings = {theme:'system', textSize:'normal', hideBalance:false,
      compactAmount:false, language:'id',
      notifications:{master:true, update:true, budget:true, savings:true}};
    return sd;
  }
  // pengguna baru: penjelasan tampil, Izinkan meminta izin bridge
  let flRequests = 0;
  const flBridge = {
    notificationPermissionStatus() { return 'not_asked'; },
    requestNotificationPermission() { flRequests++; },
    syncNotificationData() {}, openAppSettings() {}
  };
  const domFL = makeDom(true, firstLaunchSeed(), flBridge);
  const dFL = domFL.window.document;
  check('first launch: penjelasan izin tampil sekali di awal',
    dFL.getElementById('firstLaunchOverlay').classList.contains('open') &&
    dFL.getElementById('firstLaunchMessage').textContent.includes('budget yang mendekati batas'));
  dFL.getElementById('firstLaunchAllowBtn').click();
  check('first launch: Izinkan memanggil permintaan izin bridge', flRequests === 1);
  check('first launch: dialog tertutup setelah Izinkan',
    !dFL.getElementById('firstLaunchOverlay').classList.contains('open'));
  let flSaved = JSON.parse(domFL.window.localStorage.getItem('dompetq_v1'));
  check('first launch: penanda sudah diminta tersimpan',
    flSaved.settings.notifPermissionAsked === true);
  // buka ulang dengan data tersimpan: tidak tampil lagi
  const domFL2 = makeDom(true, flSaved, flBridge);
  check('first launch: buka ulang tidak menampilkan lagi',
    !domFL2.window.document.getElementById('firstLaunchOverlay').classList.contains('open'));
  // Lewati: tertutup, tanpa meminta izin, tidak tampil lagi
  let skipRequests = 0;
  const skipBridge = {
    notificationPermissionStatus() { return 'not_asked'; },
    requestNotificationPermission() { skipRequests++; },
    syncNotificationData() {}, openAppSettings() {}
  };
  const domSkip = makeDom(true, firstLaunchSeed(), skipBridge);
  const dSkip = domSkip.window.document;
  check('first launch: dialog tampil untuk skenario Lewati',
    dSkip.getElementById('firstLaunchOverlay').classList.contains('open'));
  dSkip.getElementById('firstLaunchSkipBtn').click();
  const skipSaved = JSON.parse(domSkip.window.localStorage.getItem('dompetq_v1'));
  check('first launch: Lewati menutup tanpa meminta izin',
    skipRequests === 0 &&
    !dSkip.getElementById('firstLaunchOverlay').classList.contains('open') &&
    skipSaved.settings.notifPermissionAsked === true);
  const domSkip2 = makeDom(true, skipSaved, skipBridge);
  check('first launch: setelah Lewati buka ulang tidak tampil',
    !domSkip2.window.document.getElementById('firstLaunchOverlay').classList.contains('open'));
  // pengguna lama yang izinnya sudah diberikan / pernah ditolak: tidak diganggu
  for (const st of ['granted', 'denied']) {
    const b = { notificationPermissionStatus() { return st; },
      requestNotificationPermission() {}, syncNotificationData() {}, openAppSettings() {} };
    const domOld = makeDom(true, firstLaunchSeed(), b);
    check('first launch: status ' + st + ' tidak menampilkan dialog',
      !domOld.window.document.getElementById('firstLaunchOverlay').classList.contains('open') &&
      JSON.parse(domOld.window.localStorage.getItem('dompetq_v1')).settings.notifPermissionAsked === true);
  }
  // tanpa bridge (web): tidak tampil
  const domWeb = makeDom(true, firstLaunchSeed());
  check('first launch: tanpa bridge Android tidak tampil',
    !domWeb.window.document.getElementById('firstLaunchOverlay').classList.contains('open'));

  // --- pilihan waktu perbandingan pemasukan vs pengeluaran ---
  function isoLocal(dt) {
    return dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0') +
      '-' + String(dt.getDate()).padStart(2,'0');
  }
  const tNow = new Date(); tNow.setHours(0,0,0,0);
  const monday = new Date(tNow); monday.setDate(tNow.getDate() - ((tNow.getDay()+6) % 7));
  const rangeTxs = [
    {id:'r1',type:'income',amount:1000000,categoryId:'inc-gaji',date:isoLocal(tNow),note:'',createdAt:1},
    {id:'r2',type:'expense',amount:200000,categoryId:'exp-makanan',date:isoLocal(tNow),note:'',createdAt:2},
    {id:'r3',type:'expense',amount:50000,categoryId:'exp-makanan',date:isoLocal(monday),note:'',createdAt:3},
    {id:'r4',type:'income',amount:2000000,categoryId:'inc-gaji',
     date:isoLocal(new Date(tNow.getFullYear(), tNow.getMonth(), 1)),note:'',createdAt:4},
    {id:'r5',type:'expense',amount:300000,categoryId:'exp-makanan',
     date:isoLocal(new Date(tNow.getFullYear(), tNow.getMonth()-1, 15)),note:'',createdAt:5},
    {id:'r6',type:'income',amount:4000000,categoryId:'inc-gaji',
     date:isoLocal(new Date(tNow.getFullYear(), tNow.getMonth()-2, 15)),note:'',createdAt:6},
    {id:'r7',type:'expense',amount:600000,categoryId:'exp-makanan',
     date:isoLocal(new Date(tNow.getFullYear(), tNow.getMonth()-5, 15)),note:'',createdAt:7},
    {id:'r8',type:'income',amount:8000000,categoryId:'inc-gaji',
     date:isoLocal(new Date(tNow.getFullYear(), 0, 15)),note:'',createdAt:8},
    {id:'r9',type:'expense',amount:700000,categoryId:'exp-makanan',
     date:isoLocal(new Date(tNow.getFullYear()-1, 11, 15)),note:'',createdAt:9}];
  function expectedRange(range) {
    let start, end;
    if (range === 'week') {
      start = new Date(monday); end = new Date(monday); end.setDate(monday.getDate()+6);
    } else if (range === 'month') {
      start = new Date(tNow.getFullYear(), tNow.getMonth(), 1);
      end = new Date(tNow.getFullYear(), tNow.getMonth()+1, 0);
    } else if (range === 'year') {
      start = new Date(tNow.getFullYear(), 0, 1);
      end = new Date(tNow.getFullYear(), 11, 31);
    } else {
      const n = range === '3months' ? 3 : 6;
      start = new Date(tNow.getFullYear(), tNow.getMonth()-(n-1), 1);
      end = new Date(tNow.getFullYear(), tNow.getMonth()+1, 0);
    }
    const sIso = isoLocal(start), eIso = isoLocal(end);
    let inc = 0, exp = 0;
    for (const t of rangeTxs) {
      if (t.date >= sIso && t.date <= eIso) {
        if (t.type === 'income') inc += t.amount; else exp += t.amount;
      }
    }
    return {inc, exp, diff: inc-exp};
  }
  function fmtExpected(n) {
    return 'Rp' + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function rangeSeed(lang, range) {
    return { initialBalance:0, categories:seed.categories, transactions:rangeTxs,
      budgets:{}, savingsGoals:[],
      settings:{theme:'system',textSize:'normal',hideBalance:false,compactAmount:false,
        language:lang, notifPermissionAsked:true, compareRange:range,
        notifications:{master:true,update:true,budget:true,savings:true}} };
  }
  const domRange = makeDom(true, rangeSeed('id', undefined));
  const dRange = domRange.window.document;
  check('rentang: default 6 bulan terakhir aktif',
    dRange.querySelector('[data-range="6months"]').classList.contains('active') &&
    dRange.getElementById('barTitle').textContent.includes('6 bulan terakhir') &&
    dRange.querySelectorAll('#barBox .bar-col').length === 6);
  for (const range of ['week','month','3months','6months','year']) {
    dRange.querySelector('[data-range="' + range + '"]').click();
    const exp = expectedRange(range);
    const sumTxt = dRange.getElementById('rangeSummary').textContent;
    check('rentang ' + range + ': total pemasukan/pengeluaran/selisih benar',
      sumTxt.includes(fmtExpected(exp.inc)) && sumTxt.includes(fmtExpected(exp.exp)) &&
      sumTxt.includes(fmtExpected(exp.diff)) &&
      sumTxt.includes(exp.diff >= 0 ? 'Surplus' : 'Defisit'),
      sumTxt + ' | expected ' + JSON.stringify(exp));
    check('rentang ' + range + ': pilihan tersimpan',
      JSON.parse(domRange.window.localStorage.getItem('dompetq_v1')).settings.compareRange === range);
  }
  check('rentang: judul tahun ini tidak mengklaim 6 bulan',
    dRange.getElementById('barTitle').textContent.includes('Tahun ini') &&
    !dRange.getElementById('barTitle').textContent.includes('6 bulan'));
  check('rentang: grafik tahun ini 12 kolom',
    dRange.querySelectorAll('#barBox .bar-col').length === 12);
  dRange.querySelector('[data-range="week"]').click();
  check('rentang: grafik minggu ini 7 kolom per hari',
    dRange.querySelectorAll('#barBox .bar-col').length === 7 &&
    dRange.getElementById('barBox').textContent.includes('Sen'));
  dRange.querySelector('[data-range="month"]').click();
  const daysInMonth = new Date(tNow.getFullYear(), tNow.getMonth()+1, 0).getDate();
  check('rentang: grafik bulan ini per minggu',
    dRange.querySelectorAll('#barBox .bar-col').length === Math.ceil(daysInMonth/7));
  // pilihan terakhir dipakai lagi saat dibuka kembali
  dRange.querySelector('[data-range="year"]').click();
  const rangeSaved = JSON.parse(domRange.window.localStorage.getItem('dompetq_v1'));
  const domRange2 = makeDom(true, rangeSaved);
  check('rentang: pilihan tersimpan dipakai saat buka ulang',
    domRange2.window.document.querySelector('[data-range="year"]').classList.contains('active') &&
    domRange2.window.document.getElementById('barTitle').textContent.includes('Tahun ini'));
  // label terjemah Inggris & Mandarin
  const domRangeEn = makeDom(true, rangeSeed('en', 'week'));
  const dRangeEn = domRangeEn.window.document;
  check('rentang EN: chip, judul, ringkasan Inggris',
    dRangeEn.querySelector('[data-range="week"]').textContent.includes('This week') &&
    dRangeEn.getElementById('barTitle').textContent.includes('Income vs expenses · This week') &&
    dRangeEn.getElementById('rangeSummary').textContent.includes('Total income'),
    dRangeEn.getElementById('barTitle').textContent + ' | ' +
    dRangeEn.getElementById('rangeSummary').textContent);
  const domRangeZh = makeDom(true, rangeSeed('zh', 'year'));
  const dRangeZh = domRangeZh.window.document;
  check('rentang ZH: chip, judul, ringkasan Mandarin',
    dRangeZh.querySelector('[data-range="year"]').textContent.includes('今年') &&
    dRangeZh.getElementById('barTitle').textContent.includes('收入与支出 · 今年') &&
    dRangeZh.getElementById('rangeSummary').textContent.includes('收入总计'),
    dRangeZh.getElementById('barTitle').textContent + ' | ' +
    dRangeZh.getElementById('rangeSummary').textContent);
  // dialog first launch terjemah Inggris
  const flEnSeed = firstLaunchSeed(); flEnSeed.settings.language = 'en';
  const domFLEn = makeDom(true, flEnSeed, flBridge);
  check('first launch EN: judul & tombol Inggris',
    domFLEn.window.document.getElementById('firstLaunchTitle').textContent.includes('Allow notifications?') &&
    domFLEn.window.document.getElementById('firstLaunchSkipBtn').textContent.includes('Skip') &&
    domFLEn.window.document.getElementById('firstLaunchAllowBtn').textContent.trim() === 'Allow',
    domFLEn.window.document.getElementById('firstLaunchTitle').textContent);



  // --- v1.6.0: ikon menyesuaikan tema ---
  (function(){
    function seedIcons(lang, theme){
      const s = JSON.parse(JSON.stringify(seed));
      s.savingsGoals = [{id:'g1',name:'Motor baru',target:20000000,deadline:'',icon:'🏍️',
        color:'#0e7a5f',createdAt:1,contributions:[{id:'c1',type:'deposit',amount:5000000,
        date:'2026-12-01',note:'',createdAt:1}]}];
      s.settings = {theme:theme||'system',currency:'IDR',textSize:'normal',
        hideBalance:false,compactAmount:false,language:lang||'id',
        notifPermissionAsked:true,compareRange:'6months',
        notifications:{master:true,update:true,budget:true,savings:true}};
      return s;
    }
    const expectedStyle = {light:'clean-light',dark:'clean-dark',anime:'anime-star',
      sakura:'sakura-blossom',cyberpunk:'cyberpunk-neon',ocean:'ocean-wave',
      forest:'forest-leaf',sunset:'sunset-sun',galaxy:'galaxy-star'};
    const expectedOrnament = {light:'○',dark:'☾',anime:'★',sakura:'✿',
      cyberpunk:'⌁',ocean:'≈',forest:'❧',sunset:'☀',galaxy:'✦'};
    let payloads = [];
    const bridge = { syncNotificationData(json){ payloads.push(JSON.parse(json)); },
      notificationPermissionStatus(){ return 'granted'; } };
    const domI = makeDom(true, seedIcons('id','system'), bridge);
    const dI = domI.window.document;
    // pemilih tema: tiap kartu punya ikon khas temanya sendiri (SVG orisinal)
    const themeBtns = Array.from(dI.querySelectorAll('[data-theme-opt]'));
    check('ikon tema: pemilih tema 10 ikon khas', themeBtns.length === 10 &&
      themeBtns.every(b => {
        const ic = b.querySelector('[data-theme-icon="' + b.getAttribute('data-theme-opt') + '"]');
        return !!ic && !!ic.querySelector('svg');
      }));
    check('ikon tema: tab bawah 6 ikon SVG fungsi',
      dI.querySelectorAll('nav.bottom [data-nav-icon] svg').length === 6);
    const catIconsBefore = Array.from(dI.querySelectorAll('#catExpenseList [data-user-icon], #catIncomeList [data-user-icon]'))
      .map(el => el.getAttribute('data-user-icon'));
    const goalIconBefore = dI.querySelector('#savingsList [data-user-icon]').getAttribute('data-user-icon');
    let stylesOk = true, userIconsOk = true, payloadOk = true;
    Object.keys(expectedStyle).forEach(function(tid){
      dI.querySelector('[data-theme-opt="' + tid + '"]').click();
      if(dI.documentElement.getAttribute('data-theme-resolved') !== tid) stylesOk = false;
      if(dI.documentElement.getAttribute('data-icon-style') !== expectedStyle[tid]) stylesOk = false;
      const st = domI.window.__themeIconStyle;
      if(!st || st.style !== expectedStyle[tid] || st.ornament !== expectedOrnament[tid]) stylesOk = false;
      const catIconsNow = Array.from(dI.querySelectorAll('#catExpenseList [data-user-icon], #catIncomeList [data-user-icon]'))
        .map(el => el.getAttribute('data-user-icon'));
      if(JSON.stringify(catIconsNow) !== JSON.stringify(catIconsBefore)) userIconsOk = false;
      const goalNow = dI.querySelector('#savingsList [data-user-icon]');
      if(!goalNow || goalNow.getAttribute('data-user-icon') !== goalIconBefore) userIconsOk = false;
      const savedI = JSON.parse(domI.window.localStorage.getItem('dompetq_v1'));
      if(savedI.categories.map(c=>c.icon).join('|') !== seed.categories.map(c=>c.icon).join('|')) userIconsOk = false;
      if(savedI.savingsGoals[0].icon !== '🏍️') userIconsOk = false;
      const wp = payloads[payloads.length-1].widget;
      if(!wp || wp.iconStyle !== expectedStyle[tid] ||
         wp.iconOrnament !== expectedOrnament[tid] ||
         !wp.themeIcon || wp.themeIcon.style !== expectedStyle[tid] ||
         wp.themeIcon.resolvedTheme !== tid) payloadOk = false;
      if(wp.goal.icon !== '🏍️') payloadOk = false;
    });
    check('ikon tema: tiap tema menerapkan gaya ikon yang benar', stylesOk);
    check('ikon tema: ikon kategori/target pilihan pengguna tidak berubah jenisnya', userIconsOk,
      catIconsBefore.join(' ') + ' / ' + goalIconBefore);
    check('ikon tema: payload widget membawa gaya ikon tema', payloadOk);
    // sistem mengikuti terang/gelap untuk gaya ikon
    dI.querySelector('[data-theme-opt="system"]').click();
    const sysResolved = dI.documentElement.getAttribute('data-theme-resolved');
    check('ikon tema: Sistem mengikuti terang/gelap',
      (sysResolved === 'light' || sysResolved === 'dark') &&
      dI.documentElement.getAttribute('data-icon-style') === expectedStyle[sysResolved],
      sysResolved);
    // bahasa tidak rusak oleh ikon/nama tema
    const domIEn = makeDom(true, seedIcons('en','anime'));
    check('ikon tema: EN nama tema & versi 1.6.0 utuh',
      domIEn.window.document.body.textContent.includes('Anime') &&
      domIEn.window.document.body.textContent.includes('Version 1.7.2') &&
      domIEn.window.document.documentElement.getAttribute('data-icon-style') === 'anime-star');
    const domIJa = makeDom(true, seedIcons('ja','galaxy'));
    check('ikon tema: JA nama tema & versi 1.6.0 utuh',
      domIJa.window.document.body.textContent.includes('銀河') &&
      domIJa.window.document.body.textContent.includes('バージョン 1.7.2') &&
      domIJa.window.document.documentElement.getAttribute('data-icon-style') === 'galaxy-star');
    // kontras badge ikon semua tema dari CSS variables aktual
    function lum2(hex){
      const c=[1,3,5].map(i=>parseInt(hex.substr(i,2),16)/255)
        .map(u=>u<=0.03928?u/12.92:Math.pow((u+0.055)/1.055,2.4));
      return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
    }
    let minBadge = 99, iconThemes = 0;
    const re2 = /data-theme-resolved="(\w+)"\]\{([^}]*)\}/g; let m2;
    while((m2 = re2.exec(html)) !== null){
      const vars = {};
      m2[2].split(';').forEach(part=>{
        const i = part.indexOf(':');
        if(i > 0) vars[part.slice(0,i).trim()] = part.slice(i+1).trim();
      });
      if(vars['--icon-badge-bg'] && vars['--icon-badge-fg'] && vars['--icon-ornament']){
        iconThemes++;
        const l = [lum2(vars['--icon-badge-bg']), lum2(vars['--icon-badge-fg'])]
          .sort((x,y)=>y-x);
        minBadge = Math.min(minBadge, (l[0]+0.05)/(l[1]+0.05));
      }
    }
    check('ikon tema: 9 palet punya variabel ikon', iconThemes === 9, String(iconThemes));
    check('ikon tema: kontras badge semua tema >= 4.5', minBadge >= 4.5, minBadge.toFixed(2));
  })();

  // palet v1.5.1: kontras WCAG semua tema dari CSS variables aktual
  (function(){
    function lum(hex){
      const c=[1,3,5].map(i=>parseInt(hex.substr(i,2),16)/255)
        .map(u=>u<=0.03928?u/12.92:Math.pow((u+0.055)/1.055,2.4));
      return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
    }
    function ratio(a,b){
      const l=[lum(a),lum(b)].sort((x,y)=>y-x);
      return (l[0]+0.05)/(l[1]+0.05);
    }
    const themeVars={};
    let m;
    const re=/data-theme-resolved="(\w+)"\]\{([^}]*)\}/g;
    while((m=re.exec(html))!==null){
      const vars={};
      m[2].split(';').forEach(part=>{
        const i=part.indexOf(':');
        if(i>0) vars[part.slice(0,i).trim()]=part.slice(i+1).trim();
      });
      themeVars[m[1]]=vars;
    }
    const textPairs=[['--text','--card'],['--muted','--card'],['--muted','--bg'],
      ['--muted','--nav-bg'],['--primary-strong','--nav-bg'],['--on-primary','--primary'],
      ['--primary-strong','--primary-soft'],['--income','--card'],['--expense','--card'],
      ['--income','--bg'],['--expense','--bg'],['--warn','--card'],
      ['--on-income','--income'],['--on-expense','--expense'],['--toast-text','--toast-bg'],
      ['--muted','--input-bg']];
    let minText=99, minHeader=99, minGraphic=99, themesSeen=0;
    Object.keys(themeVars).forEach(name=>{
      themesSeen++;
      const v=themeVars[name];
      textPairs.forEach(pr=>{ minText=Math.min(minText,ratio(v[pr[0]],v[pr[1]])); });
      ['--header-bg','--balance-bg'].forEach(bg=>{
        (v[bg].match(/#[0-9a-f]{6}/gi)||[]).forEach(stop=>{
          const fg=bg==='--header-bg'?v['--header-text']:v['--on-balance'];
          minHeader=Math.min(minHeader,ratio(fg,stop));
        });
      });
      ['--progress','--warn','--danger'].forEach(fg=>{
        minGraphic=Math.min(minGraphic,ratio(v[fg],v['--track']));
      });
    });
    check('palet: 9 palet tema terparse', themesSeen===9, String(themesSeen));
    check('palet: kontras teks semua tema >= 5.5', minText>=5.5, minText.toFixed(2));
    check('palet: kontras header/saldo semua tema >= 6.4', minHeader>=6.4, minHeader.toFixed(2));
    check('palet: kontras grafik/progress semua tema >= 4.0', minGraphic>=4.0, minGraphic.toFixed(2));
  })();

  // --- v1.7.0: Sinkron otomatis terenkripsi (fetch + WebCrypto tiruan) ---
  const nodeCrypto = require('crypto');
  const nodeUtil = require('util');
  function makeSyncDom(seedObj, cfg, meta, fetchImpl, confirmImpl) {
    return new JSDOM(html, {
      url: 'https://localhost/index.html',
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse(window) {
        window.confirm = confirmImpl || (() => true);
        window.scrollTo = () => {};
        Object.defineProperty(window, 'crypto',
          {value: nodeCrypto.webcrypto, configurable: true});
        window.TextEncoder = nodeUtil.TextEncoder;
        window.TextDecoder = nodeUtil.TextDecoder;
        window.fetch = fetchImpl;
        window.localStorage.setItem('dompetq_v1', JSON.stringify(seedObj));
        if (cfg) window.localStorage.setItem('dompetq_sync_v1', JSON.stringify(cfg));
        if (meta) window.localStorage.setItem('dompetq_sync_meta_v1', JSON.stringify(meta));
      }
    });
  }
  function mockGithubServer(initialEnvelope, initialSha) {
    const server = {
      file: initialEnvelope ? {envelope: initialEnvelope, sha: initialSha || 'sha-awal'} : null,
      calls: [], putCount: 0,
      fetch(url, opts) {
        opts = opts || {};
        const method = opts.method || 'GET';
        server.calls.push({url, method, headers: opts.headers || {},
          body: opts.body ? JSON.parse(opts.body) : null});
        const respond = (status, obj) => Promise.resolve({
          ok: status >= 200 && status < 300, status,
          json: () => Promise.resolve(obj)});
        if (!String(url).includes('/repos/armpxz/DompetQ-data/contents/data.enc.json'))
          return respond(404, {message: 'Not Found'});
        if (method === 'GET') {
          if (!server.file) return respond(404, {message: 'Not Found'});
          return respond(200, {sha: server.file.sha,
            content: Buffer.from(JSON.stringify(server.file.envelope), 'utf8').toString('base64'),
            encoding: 'base64'});
        }
        if (method === 'PUT') {
          const body = JSON.parse(opts.body);
          if (server.file && body.sha !== server.file.sha)
            return respond(422, {message: 'sha mismatch'});
          if (!server.file && body.sha)
            return respond(422, {message: 'unexpected sha'});
          server.putCount++;
          server.file = {
            envelope: JSON.parse(Buffer.from(body.content, 'base64').toString('utf8')),
            sha: 'sha-' + server.putCount};
          return respond(server.putCount === 1 && !initialEnvelope ? 201 : 200,
            {content: {sha: server.file.sha}});
        }
        return respond(405, {});
      }
    };
    return server;
  }
  async function waitFor(fn, label, timeoutMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeoutMs || 8000)) {
      if (fn()) return true;
      await new Promise(r => setTimeout(r, 50));
    }
    console.log('waitFor timeout: ' + label);
    return false;
  }
  const syncCfg = {token: 'token-tes', passphrase: 'kata-sandi-tes',
    deviceId: 'dev-tes', owner: 'armpxz', repo: 'DompetQ-data'};
  const syncSeed = () => JSON.parse(JSON.stringify(seed));

  // UI sinkron tampil, belum aktif
  const domSyncUi = makeSyncDom(syncSeed(), null, null,
    () => Promise.reject(new Error('offline')));
  const dSyncUi = domSyncUi.window.document;
  check('sinkron: baris Sinkron otomatis ada, status Belum aktif',
    !!dSyncUi.getElementById('syncRowBtn') &&
    dSyncUi.getElementById('syncRowSub').textContent.includes('Belum aktif'));
  dSyncUi.getElementById('syncRowBtn').click();
  check('sinkron: sheet terbuka, tombol aktifkan tampil, input password',
    dSyncUi.getElementById('syncSheet').classList.contains('open') &&
    dSyncUi.getElementById('syncEnableBtn').style.display !== 'none' &&
    dSyncUi.getElementById('syncTokenInput').type === 'password' &&
    dSyncUi.getElementById('syncPassInput').type === 'password');

  // enkripsi -> dekripsi bolak-balik; envelope tanpa plaintext
  const Sync = domSyncUi.window.DompetQSync;
  check('sinkron: API DompetQSync tersedia', !!Sync && typeof Sync.encryptData === 'function');
  const plainData = syncSeed();
  const envelope = await Sync.encryptData(plainData, 'kata-sandi-tes', 'dev-tes', 2000);
  check('sinkron: envelope v1 + salt/iv/ciphertext',
    envelope.v === 1 && envelope.updatedAt === 2000 &&
    envelope.deviceId === 'dev-tes' && !!envelope.salt && !!envelope.iv &&
    !!envelope.ciphertext);
  const envelopeJson = JSON.stringify(envelope);
  check('sinkron: envelope tidak mengandung plaintext transaksi',
    !envelopeJson.includes('Gaji Desember') && !envelopeJson.includes('Makan siang') &&
    !envelopeJson.includes('5000000') && !envelopeJson.includes('kata-sandi-tes'));
  const roundtrip = await Sync.decryptEnvelope(envelope, 'kata-sandi-tes');
  check('sinkron: dekripsi menghasilkan data sama persis',
    JSON.stringify(roundtrip) === JSON.stringify(plainData));
  let wrongPassMsg = '';
  try { await Sync.decryptEnvelope(envelope, 'salah-total'); }
  catch (e) { wrongPassMsg = e.message; }
  check('sinkron: kata sandi salah -> error jelas',
    wrongPassMsg.includes('Kata sandi sinkron salah'), wrongPassMsg);

  // pull: remote lebih baru mengganti data lokal saat aplikasi dibuka
  const remoteData = syncSeed();
  remoteData.transactions.push({id: 't-cloud', type: 'expense', amount: 12345,
    categoryId: 'exp-makanan', date: '2026-12-16', note: 'Dari cloud', createdAt: 99});
  const remoteEnvelope = await Sync.encryptData(remoteData, 'kata-sandi-tes', 'dev-lain', 2000);
  const serverPull = mockGithubServer(remoteEnvelope, 'sha-cloud');
  const domPull = makeSyncDom(syncSeed(), syncCfg,
    {lastRemoteUpdatedAt: 1000, lastSyncedAt: 1000, dirty: false},
    serverPull.fetch);
  const pulled = await waitFor(() => {
    const cur = JSON.parse(domPull.window.localStorage.getItem('dompetq_v1'));
    return cur.transactions.some(t => t.note === 'Dari cloud');
  }, 'pull remote');
  check('sinkron: pull remote lebih baru mengganti data lokal', pulled);
  const pullMeta = JSON.parse(domPull.window.localStorage.getItem('dompetq_sync_meta_v1'));
  check('sinkron: meta setelah pull bersih & lastRemote=2000',
    pullMeta.dirty === false && pullMeta.lastRemoteUpdatedAt === 2000 &&
    pullMeta.lastSyncedAt > 1000, JSON.stringify(pullMeta));
  check('sinkron: tanpa notifikasi sukses sinkron',
    !domPull.window.document.getElementById('toast').textContent
      .includes('Data tersinkron dari perangkat lain'),
    domPull.window.document.getElementById('toast').textContent);
  check('sinkron: token/kata sandi tidak masuk data utama',
    !domPull.window.localStorage.getItem('dompetq_v1').includes('token-tes') &&
    !domPull.window.localStorage.getItem('dompetq_v1').includes('kata-sandi-tes'));

  // push: saveData menandai dirty, debounce mengunggah PUT dengan sha
  const serverPush = mockGithubServer(remoteEnvelope, 'sha-awal');
  const domPush = makeSyncDom(syncSeed(), syncCfg,
    {lastRemoteUpdatedAt: 2000, lastSyncedAt: 2000, dirty: false},
    serverPush.fetch);
  await waitFor(() => serverPush.calls.some(c => c.method === 'GET'), 'GET awal push');
  await new Promise(r => setTimeout(r, 200)); // pull awal selesai (up-to-date)
  const dPush = domPush.window.document;
  dPush.getElementById('fabAdd').click();
  dPush.getElementById('txAmount').value = '31000';
  dPush.getElementById('txNote').value = 'Kopi sinkron';
  dPush.getElementById('txSaveBtn').click();
  const dirtyMeta = JSON.parse(domPush.window.localStorage.getItem('dompetq_sync_meta_v1'));
  check('sinkron: saveData menandai dirty', dirtyMeta.dirty === true,
    JSON.stringify(dirtyMeta));
  const pushed = await waitFor(() => serverPush.putCount === 1, 'PUT debounce', 9000);
  check('sinkron: push otomatis setelah saveData (debounce)', pushed);
  const putCall = serverPush.calls.find(c => c.method === 'PUT');
  check('sinkron: PUT memakai sha dari GET + header Authorization',
    !!putCall && putCall.body.sha === 'sha-awal' &&
    putCall.headers.Authorization === 'Bearer token-tes' &&
    putCall.headers.Accept === 'application/vnd.github+json',
    putCall ? JSON.stringify(putCall.body).slice(0, 120) : 'tidak ada PUT');
  const pushedData = await Sync.decryptEnvelope(serverPush.file.envelope, 'kata-sandi-tes');
  check('sinkron: isi cloud terdekripsi memuat transaksi baru',
    pushedData.transactions.some(t => t.note === 'Kopi sinkron' && t.amount === 31000));
  const pushMeta = JSON.parse(domPush.window.localStorage.getItem('dompetq_sync_meta_v1'));
  check('sinkron: meta setelah push bersih',
    pushMeta.dirty === false && pushMeta.lastRemoteUpdatedAt === serverPush.file.envelope.updatedAt,
    JSON.stringify(pushMeta));

  // konflik: lokal dirty + remote berubah -> confirm, pilih cloud
  let conflictMsg = '';
  const serverConflict = mockGithubServer(remoteEnvelope, 'sha-konflik');
  const domConflict = makeSyncDom(syncSeed(), syncCfg,
    {lastRemoteUpdatedAt: 1000, lastSyncedAt: 1000, dirty: true},
    serverConflict.fetch,
    (msg) => { conflictMsg = msg; return false; });
  const conflictResolved = await waitFor(() => {
    const cur = JSON.parse(domConflict.window.localStorage.getItem('dompetq_v1'));
    return cur.transactions.some(t => t.note === 'Dari cloud');
  }, 'konflik pilih cloud');
  check('sinkron: konflik memicu confirm dengan dua pilihan jelas',
    conflictMsg.includes('timpa cloud dengan data perangkat ini') &&
    conflictMsg.includes('pakai data dari cloud'), conflictMsg.slice(0, 80));
  check('sinkron: konflik pilih cloud -> tidak ada PUT, data cloud dipakai',
    conflictResolved && serverConflict.putCount === 0);

  // konflik: pilih timpa dengan data perangkat ini -> PUT dengan sha remote
  const serverOverwrite = mockGithubServer(remoteEnvelope, 'sha-konflik2');
  const domOverwrite = makeSyncDom(syncSeed(), syncCfg,
    {lastRemoteUpdatedAt: 1000, lastSyncedAt: 1000, dirty: true},
    serverOverwrite.fetch, () => true);
  const overwritten = await waitFor(() => serverOverwrite.putCount === 1,
    'konflik timpa cloud');
  const owPut = serverOverwrite.calls.find(c => c.method === 'PUT');
  check('sinkron: konflik pilih perangkat ini -> PUT dengan sha remote',
    overwritten && !!owPut && owPut.body.sha === 'sha-konflik2');
  check('sinkron: konflik timpa -> data lokal tidak diganti cloud',
    !JSON.parse(domOverwrite.window.localStorage.getItem('dompetq_v1'))
      .transactions.some(t => t.note === 'Dari cloud'));

  // kata sandi salah saat pull: data lokal utuh, status error jelas
  const serverWrong = mockGithubServer(remoteEnvelope, 'sha-salah');
  const domWrong = makeSyncDom(syncSeed(),
    Object.assign({}, syncCfg, {passphrase: 'bukan-ini'}),
    {lastRemoteUpdatedAt: 1000, lastSyncedAt: 1000, dirty: false},
    serverWrong.fetch);
  const wrongShown = await waitFor(() =>
    domWrong.window.document.getElementById('syncRowSub').textContent
      .includes('Kata sandi sinkron salah'), 'status kata sandi salah');
  check('sinkron: kata sandi salah tampil di status', wrongShown,
    domWrong.window.document.getElementById('syncRowSub').textContent);
  check('sinkron: kata sandi salah tidak mengubah data lokal',
    !JSON.parse(domWrong.window.localStorage.getItem('dompetq_v1'))
      .transactions.some(t => t.note === 'Dari cloud') &&
    serverWrong.putCount === 0);


  // aktivasi pertama: cloud kosong -> PUT tanpa sha, config tersimpan terpisah
  const serverEnable = mockGithubServer(null);
  const domEnable = makeSyncDom(syncSeed(), null, null, serverEnable.fetch);
  const dEnable = domEnable.window.document;
  dEnable.getElementById('syncRowBtn').click();
  dEnable.getElementById('syncTokenInput').value = 'token-tes';
  dEnable.getElementById('syncPassInput').value = 'kata-sandi-tes';
  dEnable.getElementById('syncEnableBtn').click();
  const enabled = await waitFor(() => serverEnable.putCount === 1, 'PUT aktivasi');
  const enablePut = serverEnable.calls.find(c => c.method === 'PUT');
  check('sinkron: aktivasi pertama mengunggah tanpa sha',
    enabled && !!enablePut && !('sha' in enablePut.body));
  const savedCfg = JSON.parse(domEnable.window.localStorage.getItem('dompetq_sync_v1'));
  check('sinkron: config tersimpan terpisah dengan deviceId',
    savedCfg.token === 'token-tes' && !!savedCfg.deviceId &&
    savedCfg.owner === 'armpxz' && savedCfg.repo === 'DompetQ-data');
  check('sinkron: setelah aktif tombol Sinkron sekarang + Putuskan tampil',
    dEnable.getElementById('syncNowBtn').style.display !== 'none' &&
    dEnable.getElementById('syncDisableBtn').style.display !== 'none' &&
    dEnable.getElementById('syncEnableBtn').style.display === 'none');
  // putuskan sinkron: config+meta hilang, data lokal tetap
  dEnable.getElementById('syncDisableBtn').click();
  check('sinkron: putuskan meminta konfirmasi',
    dEnable.getElementById('confirmOverlay').classList.contains('open'));
  dEnable.getElementById('confirmOkBtn').click();
  check('sinkron: setelah putuskan config hilang, data lokal tetap',
    domEnable.window.localStorage.getItem('dompetq_sync_v1') === null &&
    JSON.parse(domEnable.window.localStorage.getItem('dompetq_v1')).transactions.length ===
      seed.transactions.length &&
    dEnable.getElementById('syncRowSub').textContent.includes('Belum aktif'));

  console.log(fails === 0 ? '\nSEMUA TES LULUS' : '\n' + fails + ' TES GAGAL');
  process.exit(fails ? 1 : 0);
})();

