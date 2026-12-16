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

function makeDom(withSeed) {
  return new JSDOM(html, {
    url: 'https://localhost/index.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.confirm = () => true;
      window.scrollTo = () => {};
      if (withSeed) window.localStorage.setItem('keuangan_pribadi_v1', JSON.stringify(seed));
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
let saved = JSON.parse(dom.window.localStorage.getItem('keuangan_pribadi_v1'));
check('transaksi baru tersimpan (5 total)', saved.transactions.length === 5, String(saved.transactions.length));
check('catatan kopi ada', saved.transactions.some(t => t.note === 'Kopi' && t.amount === 25000));

// --- atur budget lewat UI ---
const budgetRow = d.querySelector('#budgetList [data-budget-cat="exp-belanja"]');
check('baris budget belanja ada', !!budgetRow);
budgetRow.click();
d.getElementById('budgetAmount').value = '400000';
d.getElementById('budgetSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('keuangan_pribadi_v1'));
const mk = Object.keys(saved.budgets).find(k => saved.budgets[k]['exp-belanja'] === 400000);
check('budget belanja tersimpan', !!mk, JSON.stringify(saved.budgets));

// --- tambah kategori ---
d.getElementById('addCategoryBtn').click();
d.getElementById('catName').value = 'Kopi & Cafe';
d.getElementById('catSaveBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('keuangan_pribadi_v1'));
check('kategori baru tersimpan', saved.categories.some(c => c.name === 'Kopi & Cafe'));

// --- hapus transaksi ---
const firstTx = d.querySelector('#recentTx .tx');
firstTx.click();
check('tombol hapus tampil saat edit', d.getElementById('txDeleteBtn').style.display !== 'none');
const before = JSON.parse(dom.window.localStorage.getItem('keuangan_pribadi_v1')).transactions.length;
d.getElementById('txDeleteBtn').click();
check('dialog konfirmasi tampil', d.getElementById('confirmOverlay').classList.contains('open'));
d.getElementById('confirmOkBtn').click();
saved = JSON.parse(dom.window.localStorage.getItem('keuangan_pribadi_v1'));
check('transaksi terhapus', saved.transactions.length === before - 1);

// --- keadaan kosong awal ---
const dom2 = makeDom(false);
const d2 = dom2.window.document;
check('kosong: saldo Rp0', d2.getElementById('balanceNow').textContent === 'Rp0', d2.getElementById('balanceNow').textContent);
check('kosong: kategori bawaan tampil', d2.querySelectorAll('#catExpenseList .cat-row').length === 8,
  String(d2.querySelectorAll('#catExpenseList .cat-row').length));
check('kosong: pesan belum ada transaksi', d2.getElementById('recentTx').textContent.includes('Belum ada transaksi'));

console.log(fails === 0 ? '\nSEMUA TES LULUS' : '\n' + fails + ' TES GAGAL');
process.exit(fails ? 1 : 0);
