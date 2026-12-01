/**
 * ─────────────────────────────────────────────────────────────
 *  가족 공용 기프티콘 보관함 — Google Apps Script 웹앱  (v1)
 * ─────────────────────────────────────────────────────────────
 *  가족이 구글 로그인 없이 [링크 + 4자리 PIN] 만으로 기프티콘을
 *  보고, 등록하고, 사용 완료 체크할 수 있게 해 주는 아주 작은 API 입니다.
 *  웹페이지(https://eblovekk-blip.github.io/bina/gifticon/)가 이 웹앱을 부릅니다.
 *
 *  [설치 4단계]
 *   1) 스프레드시트 「가족 공용 기프티콘 보관함」 → 확장 프로그램 → Apps Script
 *   2) 이 파일 전체를 Code.gs 에 붙여넣고 저장(Ctrl+S)
 *   3) 아래 DEFAULT_PIN 을 가족 PIN(4자리)으로 바꾸기         ← ★ 꼭 바꾸세요
 *      (코드를 고치기 싫으면 편집기에서 setFamilyPin('1234') 를 한 번 실행해도 됩니다.
 *       → 스크립트 속성 FAMILY_PIN 에 저장되어 코드보다 우선 적용됩니다.)
 *   4) 배포 → 새 배포 → 유형 '웹 앱'
 *        · 설명: 가족 기프티콘 API
 *        · 다음 사용자로 실행: 나
 *        · 액세스 권한: 모든 사용자
 *      → 배포 → 웹 앱 URL(.../exec) 복사
 *      → 가족 기프티콘 페이지의 [연결 설정]에 그 URL 을 붙여넣기
 *
 *  ※ 이 파일은 템플릿입니다. 실제 PIN·가족 기프티콘 정보는 여기(공개 저장소)에
 *     절대 적지 말고, 배포한 프로젝트의 스크립트 속성이나 시트에만 두세요.
 * ─────────────────────────────────────────────────────────────
 */

/* ── 설정 ─────────────────────────────────────────────────── */

// ★ 배포 전에 반드시 4자리 PIN 으로 바꾸세요. (예: '1234' → 가족만 아는 번호)
var DEFAULT_PIN = '1234';

// 이 스크립트를 시트에 '바인딩'해서 만들었다면 비워 두세요(자동 인식).
// 독립 스크립트로 만들었다면 스프레드시트 ID 를 넣으세요.
var SPREADSHEET_ID = '';

// 시트 탭 이름과 열 순서 (바꾸지 않는 것을 권장)
var SHEET_NAME = 'gifticons';
var HEADERS = ['id', 'brand', 'title', 'amount', 'balance', 'expiry', 'barcode',
               'owner', 'status', 'used_by', 'used_at', 'memo', 'image_data', 'created_at'];

// 시트 한 칸(50,000자) 제한보다 조금 여유를 둔 이미지 최대 길이
var MAX_IMAGE_CHARS = 49000;

// 수정을 허용하는 필드 (그 밖의 값은 무시)
var EDITABLE = ['brand', 'title', 'amount', 'balance', 'expiry', 'barcode',
                'owner', 'status', 'used_by', 'used_at', 'memo', 'image_data'];


/* ── PIN 관리 ─────────────────────────────────────────────── */

var PIN_KEY = 'FAMILY_PIN';

/** 스크립트 속성에 PIN 저장 (편집기에서 한 번 실행하세요) */
function setFamilyPin(pin) {
  var v = String(pin == null ? '' : pin).replace(/\s/g, '');
  if (!/^\d{4}$/.test(v)) throw new Error('PIN 은 숫자 4자리여야 합니다.');
  PropertiesService.getScriptProperties().setProperty(PIN_KEY, v);
  return 'PIN 이 ' + v + ' (으)로 저장되었습니다.';
}

/** 저장된 PIN 확인 (편집기에서 실행 → 로그 보기) */
function showFamilyPin() {
  Logger.log('현재 PIN: ' + getPin_());
  return getPin_();
}

/** 저장된 PIN 삭제 → DEFAULT_PIN 사용 */
function clearFamilyPin() {
  PropertiesService.getScriptProperties().deleteProperty(PIN_KEY);
  return '저장된 PIN 을 지웠습니다. DEFAULT_PIN 을 사용합니다.';
}

function getPin_() {
  var saved = '';
  try { saved = PropertiesService.getScriptProperties().getProperty(PIN_KEY) || ''; } catch (e) {}
  return saved || DEFAULT_PIN;
}


/* ── 웹앱 진입점 ──────────────────────────────────────────── */

function doGet(e) {
  return handle_(e, 'GET');
}

function doPost(e) {
  return handle_(e, 'POST');
}

function handle_(e, method) {
  var p = readParams_(e);
  var callback = String(p.callback || '').replace(/[^\w$.]/g, '');

  var out;
  try {
    if (String(p.pin || '') !== getPin_()) {
      out = { ok: false, error: 'INVALID_PIN' };
    } else {
      var action = String(p.action || 'list');
      switch (action) {
        case 'ping':   out = { ok: true, version: 'v1' }; break;
        case 'list':   out = { ok: true, items: listItems_() }; break;
        case 'add':    out = addItem_(p); break;
        case 'update': out = updateItem_(p); break;
        case 'toggle': out = toggleItem_(p); break;
        case 'delete': out = deleteItem_(p); break;
        default:       out = { ok: false, error: 'UNKNOWN_ACTION', message: action };
      }
    }
  } catch (err) {
    out = { ok: false, error: 'SERVER_ERROR', message: String((err && err.message) || err) };
  }
  return reply_(out, callback);
}

/** GET 쿼리 또는 POST 본문(JSON/폼)을 하나의 객체로 */
function readParams_(e) {
  var p = {};
  var q = (e && e.parameter) || {};
  for (var k in q) { if (Object.prototype.hasOwnProperty.call(q, k)) p[k] = q[k]; }

  if (e && e.postData && e.postData.contents) {
    var body = e.postData.contents;
    try {
      var j = JSON.parse(body);
      if (j && typeof j === 'object') {
        for (var k2 in j) { if (Object.prototype.hasOwnProperty.call(j, k2)) p[k2] = j[k2]; }
      }
    } catch (ignore) {
      // 스프레드시트는 e.parameter 로 이미 처리됨
    }
  }
  return p;
}

/**
 * 응답. callback 이 있으면 JSONP(스크립트 태그로 읽기) 형식으로 돌려줍니다.
 * 가족 페이지는 읽기는 이 방식(JSONP), 쓰기는 POST 로 호출합니다.
 */
function reply_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService
      .createTextOutput('/**/' + callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}


/* ── 시트 다루기 ──────────────────────────────────────────── */

function sheet_() {
  var ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('스프레드시트를 찾지 못했습니다. SPREADSHEET_ID 를 설정하세요.');
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
  }
  ensureHeader_(sh);
  return sh;
}

/** 1행 헤더가 없거나 비어 있으면 채워 넣는다 */
function ensureHeader_(sh) {
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    return;
  }
  var first = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  var hasAny = false;
  for (var i = 0; i < first.length; i++) { if (String(first[i] || '').trim()) { hasAny = true; break; } }
  if (!hasAny) sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
}

/** 열 이름 → 0부터 시작하는 열 번호 */
function col_(name) {
  var idx = HEADERS.indexOf(name);
  if (idx < 0) throw new Error('알 수 없는 열: ' + name);
  return idx + 1;
}

function dateStr_(v, sh) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    var tz = 'Asia/Seoul';
    try { tz = sh.getParent().getSpreadsheetTimeZone() || tz; } catch (e) {}
    return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return s;
}

function num_(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(String(v).replace(/[,\s원₩]/g, ''));
  return isNaN(n) ? '' : n;
}

function listItems_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var out = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var id = String(row[0] || '').trim();
    if (!id) continue;                       // 빈 줄은 건너뛴다
    var o = { _row: r + 2 };
    for (var c = 0; c < HEADERS.length; c++) {
      var key = HEADERS[c];
      var v = row[c];
      if (key === 'amount' || key === 'balance') o[key] = num_(v);
      else if (key === 'expiry') o[key] = dateStr_(v, sh);
      else if (key === 'created_at') o[key] = (Object.prototype.toString.call(v) === '[object Date]')
        ? v.toISOString() : String(v || '');
      else o[key] = v == null ? '' : String(v);
    }
    if (!o.status) o.status = 'available';
    out.push(o);
  }
  return out;
}

function findRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, col_('id'), last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(id).trim()) return i + 2;
  }
  return 0;
}

function nowIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ss+09:00");
}

/** 아이디 중복 호출을 안전하게: 이미 같은 id 가 있으면 그대로 돌려준다 */
function addItem_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var id = String(p.id || '').trim() || Utilities.getUuid();
    var exists = findRow_(sh, id);
    if (exists) return { ok: true, item: listItems_().filter(function (x) { return x.id === id; })[0] || { id: id }, duplicate: true };

    var image = String(p.image_data || '');
    if (image.length > MAX_IMAGE_CHARS) throw new Error('이미지가 너무 큽니다(압축 후 다시 시도).');

    var row = [
      id,
      String(p.brand || '').trim(),
      String(p.title || '').trim(),
      num_(p.amount),
      num_(p.balance !== undefined && p.balance !== '' ? p.balance : p.amount),
      dateStr_(p.expiry, sh),
      String(p.barcode || '').trim(),
      String(p.owner || '').trim(),
      String(p.status || 'available'),
      String(p.used_by || ''),
      String(p.used_at || ''),
      String(p.memo || ''),
      image,
      String(p.created_at || nowIso_())
    ];
    sh.appendRow(row);
    return { ok: true, item: listItems_().filter(function (x) { return x.id === id; })[0] || null };
  } finally {
    lock.releaseLock();
  }
}

function updateItem_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var id = String(p.id || '').trim();
    if (!id) return { ok: false, error: 'MISSING_ID' };
    var row = findRow_(sh, id);
    if (!row) return { ok: false, error: 'NOT_FOUND' };

    var fields = p.fields && typeof p.fields === 'object' ? p.fields : p;
    var changed = [];
    for (var i = 0; i < EDITABLE.length; i++) {
      var key = EDITABLE[i];
      if (!(key in fields)) continue;
      var v = fields[key];
      if (key === 'image_data' && String(v || '').length > MAX_IMAGE_CHARS) {
        throw new Error('이미지가 너무 큽니다(압축 후 다시 시도).');
      }
      if (key === 'amount' || key === 'balance') v = num_(v);
      if (key === 'expiry') v = dateStr_(v, sh);
      sh.getRange(row, col_(key)).setValue(v === undefined || v === null ? '' : v);
      changed.push(key);
    }
    return { ok: true, changed: changed };
  } finally {
    lock.releaseLock();
  }
}

/** 사용 완료 ↔ 되돌리기 */
function toggleItem_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var id = String(p.id || '').trim();
    var row = findRow_(sh, id);
    if (!row) return { ok: false, error: 'NOT_FOUND' };

    var cur = String(sh.getRange(row, col_('status')).getValue() || 'available');
    var next = cur === 'used' ? 'available' : 'used';
    sh.getRange(row, col_('status')).setValue(next);

    if (next === 'used') {
      if (p.used_by !== undefined) sh.getRange(row, col_('used_by')).setValue(String(p.used_by || ''));
      sh.getRange(row, col_('used_at')).setValue(nowIso_());
    } else {
      sh.getRange(row, col_('used_by')).setValue('');
      sh.getRange(row, col_('used_at')).setValue('');
    }
    return { ok: true, status: next, used_by: next === 'used' ? String(p.used_by || '') : '' };
  } finally {
    lock.releaseLock();
  }
}

function deleteItem_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var row = findRow_(sh, String(p.id || '').trim());
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    sh.deleteRow(row);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}


/* ── 확인용 (편집기에서 실행) ─────────────────────────────── */

/** 시트 구조와 PIN 설정 상태를 점검합니다. */
function 점검() {
  var sh = sheet_();
  var items = listItems_();
  return {
    sheet: sh.getName(),
    rows: items.length,
    pinSet: !!PropertiesService.getScriptProperties().getProperty(PIN_KEY),
    pinLength: getPin_().length
  };
}

/** 기프티콘 한 장을 직접 넣어 보고 싶을 때 (테스트용) */
function testAdd() {
  return addItem_({
    brand: '테스트', title: '연결 확인용', amount: 1000, expiry: '2026-12-31',
    owner: '테스트', memo: '연결 확인 후 지워 주세요'
  });
}
