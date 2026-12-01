/* 임시 확인용 가짜 API (테스트 후 삭제) — 실제 기프티콘 정보 없음 */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var u = new URL(s.src);
  var cb = u.searchParams.get('callback');
  var pin = u.searchParams.get('pin');
  var action = u.searchParams.get('action') || 'list';
  var KEY = 'gifticon_mock_db_v1';
  var now = '2026-12-01T04:00:00.000Z';
  var seed = [
    { id: 'mock-1', brand: '스타벅스', title: '아메리카노 Tall', amount: 4500, balance: 4500,
      expiry: '2026-12-05', barcode: '7620 1188 4521 9034', owner: '엄마', status: 'available',
      used_by: '', used_at: '', memo: '연결 확인용', image_data: '', created_at: now },
    { id: 'mock-2', brand: '배스킨라빈스', title: '파인트', amount: 9800, balance: 4200,
      expiry: '2026-12-20', barcode: '4011 5522 8890', owner: '아빠', status: 'available',
      used_by: '', used_at: '', memo: '', image_data: '', created_at: now },
    { id: 'mock-3', brand: '투썸플레이스', title: '케이크 조각', amount: 6500, balance: 6500,
      expiry: '2026-11-28', barcode: '5510 0099 2211', owner: '은빈', status: 'used',
      used_by: '오빠', used_at: now, memo: '', image_data: '', created_at: now }
  ];
  var db = null;
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db || !db.length) {
    db = seed;
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  }
  var out;
  if (pin !== '1234') out = { ok: false, error: 'INVALID_PIN' };
  else if (action === 'ping') out = { ok: true, version: 'mock' };
  else if (action === 'list') out = { ok: true, items: db };
  else out = { ok: true };
  if (cb && /^[\w$.]+$/.test(cb)) window[cb](out);
})();
