<?php
declare(strict_types=1);
/* P2P Admin for shared hosting: PHP 8.1+ and MySQL/MariaDB. */
date_default_timezone_set('Asia/Dhaka');
ini_set('display_errors', '0');
ini_set('log_errors', '1');

const ROOT = __DIR__ . '/..';
const COLS = ['concerns','staff','requests','expenses','petty','bills','vendors','items','moves','vehicles','fuel','log','purchases'];
const TRANS = [
  'SUBMITTED' => ['UNDER_REVIEW','APPROVED','MORE_INFO','ON_HOLD','REJECTED'],
  'UNDER_REVIEW' => ['APPROVED','MORE_INFO','ON_HOLD','REJECTED'],
  'MORE_INFO' => ['UNDER_REVIEW','REJECTED'],
  'ON_HOLD' => ['UNDER_REVIEW','APPROVED','REJECTED'],
  'APPROVED' => ['PROCESSING','ON_HOLD'],
  'PROCESSING' => ['COMPLETED','ON_HOLD'],
  'COMPLETED' => [], 'REJECTED' => [], 'CANCELLED' => [],
];
/* What a manager may create, and which fields of an existing record they may change. Admins can do both freely. */
const MGR_CREATE = ['expenses','petty','bills','vendors','items','moves','vehicles','fuel','purchases'];
const MGR_UPDATE = [
  'items' => ['qty','price'],
  'bills' => ['paid','paidOn','expId','amount'],
  'requests' => ['status','updAt','statusAt','hist','approved','assignedTo','vendorId','items','actual','hod'],
];
const HOD_OPEN = ['SUBMITTED','MORE_INFO','UNDER_REVIEW','ON_HOLD']; // the signed copy can change until the Admin approval
const REQ_BODY = ['hod','concernId','title','dept','priority','due','desc','items','cat','est','status','statusAt','updAt','hist'];

final class Denied extends RuntimeException {}

require_once __DIR__ . '/verify.php';

function installed(): bool { return is_file(__DIR__ . '/config.php'); }
function now_ms(): int { return (int) floor(microtime(true) * 1000); }
function new_id(string $p = ''): string { return $p . bin2hex(random_bytes(9)); }
function h(?string $s): string { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function jenc($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
function n($v): float { return is_numeric($v) ? (float) $v : 0.0; }
function valid_id($s): bool { return is_string($s) && preg_match('/^[A-Za-z0-9_-]{1,64}$/', $s) === 1; }

function connect(array $c): PDO {
  return new PDO("mysql:host={$c['host']};dbname={$c['name']};charset=utf8mb4", $c['user'], $c['pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_OBJ,
    PDO::ATTR_EMULATE_PREPARES => false,
  ]);
}
function db(?PDO $set = null): PDO {
  static $pdo = null;
  if ($set) $pdo = $set;
  if (!$pdo) $pdo = connect(require __DIR__ . '/config.php');
  return $pdo;
}
function q(string $sql, array $args = []): PDOStatement { $s = db()->prepare($sql); $s->execute($args); return $s; }
function meta(string $k): ?string { $r = q('SELECT v FROM p2p_meta WHERE k=?', [$k])->fetch(); return $r ? $r->v : null; }

function create_tables(): void {
  $o = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
  foreach ([
    "CREATE TABLE IF NOT EXISTS p2p_meta (k VARCHAR(40) PRIMARY KEY, v VARCHAR(191) NOT NULL) $o",
    "CREATE TABLE IF NOT EXISTS p2p_users (id VARCHAR(64) PRIMARY KEY, name VARCHAR(120) NOT NULL, login VARCHAR(120) NULL UNIQUE, pass VARCHAR(255) NULL, owner TINYINT NOT NULL DEFAULT 0, sver INT NOT NULL DEFAULT 1, created BIGINT NOT NULL) $o",
    "CREATE TABLE IF NOT EXISTS p2p_docs (coll VARCHAR(100) CHARACTER SET ascii NOT NULL, id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, data LONGTEXT NOT NULL, rev BIGINT NOT NULL, deleted TINYINT NOT NULL DEFAULT 0, PRIMARY KEY (coll,id), KEY rev (rev)) $o",
    "CREATE TABLE IF NOT EXISTS p2p_files (id VARCHAR(64) PRIMARY KEY, name VARCHAR(191) NOT NULL, type VARCHAR(80) NOT NULL, size BIGINT NOT NULL, by_id VARCHAR(64) NOT NULL, at BIGINT NOT NULL) $o",
    "CREATE TABLE IF NOT EXISTS p2p_attempts (k CHAR(64) NOT NULL, at BIGINT NOT NULL, KEY k (k,at)) $o",
  ] as $sql) db()->exec($sql);
}

/* Runs $fn in a transaction with a fresh revision number. The lock on the rev row makes writes run one at a time. */
function tx(callable $fn) {
  $p = db(); $p->beginTransaction();
  try {
    q("UPDATE p2p_meta SET v=v+1 WHERE k='rev'");
    $rev = (int) meta('rev');
    $r = $fn($rev);
    $p->commit();
    return $r;
  } catch (Throwable $e) { if ($p->inTransaction()) $p->rollBack(); throw $e; }
}
function doc_get(string $coll, string $id): ?stdClass {
  $r = q('SELECT data FROM p2p_docs WHERE coll=? AND id=? AND deleted=0', [$coll, $id])->fetch();
  return $r ? json_decode($r->data) : null;
}
function doc_put(string $coll, string $id, stdClass $data, int $rev): void {
  q('INSERT INTO p2p_docs (coll,id,data,rev,deleted) VALUES (?,?,?,?,0) ON DUPLICATE KEY UPDATE data=VALUES(data), rev=VALUES(rev), deleted=0', [$coll, $id, jenc($data), $rev]);
}
function doc_del(string $coll, string $id, int $rev): void {
  q("UPDATE p2p_docs SET data='{}', rev=?, deleted=1 WHERE coll=? AND id=?", [$rev, $coll, $id]);
}

/* ---------- session ---------- */
function is_https(): bool { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'; }
function session_begin(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  ini_set('session.use_strict_mode', '1');
  ini_set('session.gc_maxlifetime', '43200');
  session_name('p2padmin');
  session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
  session_start();
}
/* The signed-in user with their current role, or null. The role is read from the database on every request. */
function current_user(): ?stdClass {
  $uid = $_SESSION['uid'] ?? null;
  if (!$uid) return null;
  $u = q('SELECT id,name,login,owner,sver FROM p2p_users WHERE id=? AND pass IS NOT NULL', [$uid])->fetch();
  if (!$u || (int) $u->sver !== (int) ($_SESSION['sver'] ?? 0)) return null;
  return with_role($u);
}
function with_role(stdClass $u): ?stdClass {
  $s = doc_get('staff', $u->id);
  $u->owner = (bool) $u->owner;
  $u->role = $u->owner ? 'admin' : (($s && ($s->active ?? true) !== false) ? ($s->role ?? null) : null);
  $u->concern = $u->role === 'executive' ? (string) ($s->concernId ?? '') : '';
  $u->limit = $u->role === 'manager' ? n($s->approvalLimit ?? 0) : 0.0;
  return in_array($u->role, ['admin','manager','executive'], true) ? $u : null;
}
function sign_in_session(stdClass $u): void { $_SESSION = ['uid' => $u->id, 'sver' => (int) $u->sver, 'csrf' => bin2hex(random_bytes(24))]; }
function security_headers(string $csp): void {
  header('X-Content-Type-Options: nosniff');
  header('X-Frame-Options: DENY');
  header('Referrer-Policy: same-origin');
  header('X-Robots-Tag: noindex, nofollow');
  header('Cache-Control: no-store, private');
  header('Content-Security-Policy: ' . $csp);
  if (is_https()) header('Strict-Transport-Security: max-age=15552000');
}
function check_password_rule(string $p): void { if (strlen($p) < 8) throw new Denied('The password needs at least 8 characters.'); if (strlen($p) > 72) throw new Denied('The password can have at most 72 characters.'); }

/* ---------- who sees what ---------- */
function req_visible(stdClass $u, ?stdClass $r): bool {
  return $r && ($u->role !== 'executive' || ($r->by ?? '') === $u->id || ($u->concern !== '' && ($r->concernId ?? '') === $u->concern));
}
/* The record as this user may see it, or null. */
function view_doc(stdClass $u, string $coll, string $id, stdClass $d): ?stdClass {
  if ($coll === 'log' && !$u->owner) return null; // the activity log is for the main admin only
  if ($u->role !== 'executive') return $d;
  switch ($coll) {
    case 'concerns': case 'cfg': case 'avatars': return $d;
    case 'staff': return $id === $u->id ? $d : null;
    case 'requests': return req_visible($u, $d) ? $d : null;
    case 'expenses': return $u->concern !== '' && ($d->concernId ?? '') === $u->concern ? $d : null;
    case 'vendors': return (object) ['name' => $d->name ?? '', 'active' => $d->active ?? true];
    case 'vehicles': return (object) ['reg' => $d->reg ?? '', 'model' => $d->model ?? ''];
  }
  return null;
}

/* ---------- writes ---------- */
function split_path(string $path): array {
  if (preg_match('#^requests/([A-Za-z0-9_-]{1,64})/comments/([A-Za-z0-9_-]{1,64})$#', $path, $m)) return ["requests/{$m[1]}/comments", $m[2], $m[1]];
  if (preg_match('#^([a-z]+)/([A-Za-z0-9_-]{1,64})$#', $path, $m) && (in_array($m[1], COLS, true) || $path === 'cfg/app')) return [$m[1], $m[2], null];
  throw new Denied('Unknown record.');
}
function merge_into(stdClass $a, stdClass $b): stdClass {
  foreach ($b as $k => $v) {
    if ($v instanceof stdClass && ($a->$k ?? null) instanceof stdClass) $a->$k = merge_into($a->$k, $v); else $a->$k = $v;
  }
  return $a;
}
/* History can only grow: keeps what is stored and adds the sender's new entries, stamped with their id and the server's time. */
function merge_hist(array $old, $new, stdClass $u, string $status): array {
  $seen = array_map('jenc', $old); $add = 0;
  foreach (is_array($new) ? $new : [] as $e) {
    if (!$e instanceof stdClass || in_array(jenc($e), $seen, true)) continue;
    if (++$add > 3) break;
    $x = (object) ['s' => $status, 'by' => $u->id, 'at' => now_ms(), 'note' => mb_substr((string) ($e->note ?? ''), 0, 2000)];
    if (!empty($e->ev)) $x->ev = 1;
    if (!empty($e->hod)) $x->hod = 1;
    if (n($e->amt ?? 0) > 0) $x->amt = n($e->amt) + 0;
    $old[] = $x;
  }
  return $old;
}
function check_scan(stdClass $u, ?stdClass $new, ?stdClass $old): void {
  $id = $new->hod->scan->id ?? null;
  if ($id === null || $id === ($old->hod->scan->id ?? null)) return;
  $f = valid_id($id) ? q('SELECT by_id FROM p2p_files WHERE id=?', [$id])->fetch() : null;
  if (!$f || ($f->by_id !== $u->id && $u->role !== 'admin')) throw new Denied('Please attach the signed copy again.');
}
/* Text, dates and numbers a requester sends, cut to what the page expects. A malformed record can then never break the page for others. */
function clean_items($items): array {
  if (!is_array($items) || !$items) throw new Denied('Add at least one item.');
  if (count($items) > 200) throw new Denied('A request can hold at most 200 items.');
  $txt = fn($v, int $n) => is_scalar($v) ? mb_substr(trim((string) $v), 0, $n) : '';
  $flat = function ($o) use ($txt): stdClass {
    $r = new stdClass;
    if ($o instanceof stdClass) foreach ($o as $k => $v) if (preg_match('/^\w{1,40}$/', (string) $k)) $r->$k = is_int($v) || is_float($v) ? $v : $txt($v, 2000);
    return $r;
  };
  $out = [];
  foreach ($items as $it) {
    if (!$it instanceof stdClass) throw new Denied('One of the items could not be read.');
    $name = $txt($it->name ?? '', 140); $cat = $txt($it->cat ?? '', 40);
    if ($name === '' || !preg_match('/^[a-z-]+$/', $cat) || n($it->qty ?? 0) <= 0) throw new Denied('Each item needs a category, a name and a quantity.');
    $x = (object) ['cat' => $cat, 'name' => $name, 'qty' => n($it->qty) + 0, 'unit' => $txt($it->unit ?? '', 40), 'est' => max(0, n($it->est ?? 0)) + 0, 'details' => $flat($it->details ?? null)];
    if (isset($it->proc)) $x->proc = $flat($it->proc);
    if (isset($it->actual)) $x->actual = n($it->actual) + 0;
    if (($it->fromStock ?? null) instanceof stdClass) $x->fromStock = $flat($it->fromStock);
    $out[] = $x;
  }
  return $out;
}
function clean_body(stdClass $d): void {
  foreach (['title' => 500, 'dept' => 120, 'priority' => 20, 'desc' => 5000] as $k => $len)
    if (property_exists($d, $k)) $d->$k = is_scalar($d->$k) ? mb_substr((string) $d->$k, 0, $len) : '';
  if (property_exists($d, 'due') && !(is_string($d->due) && preg_match('/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/', $d->due))) $d->due = '';
  if (property_exists($d, 'items')) {
    $d->items = clean_items($d->items); $d->cat = $d->items[0]->cat;
    $d->est = array_sum(array_map(fn($i) => $i->est, $d->items));
  }
}
function clean_hod(stdClass $u, stdClass $d, ?stdClass $old): void {
  if (!property_exists($d, 'hod') || $d->hod === null) return;
  $h = $d->hod; $s = $h->scan ?? null;
  if (!$h instanceof stdClass) throw new Denied('Please attach the signed copy again.');
  $d->hod = (object) ['name' => is_scalar($h->name ?? '') ? mb_substr((string) ($h->name ?? ''), 0, 80) : ''];
  if (!$s instanceof stdClass || !valid_id($s->id ?? null)) return;
  if ($s->id === ($old->hod->scan->id ?? null)) { $d->hod->scan = $old->hod->scan; return; }
  $f = q('SELECT name,type,size FROM p2p_files WHERE id=?', [$s->id])->fetch();
  $d->hod->scan = (object) ['id' => $s->id, 'type' => $f->type, 'name' => $f->name, 'size' => (int) $f->size, 'by' => $u->id, 'at' => now_ms()];
}
/* While processing, a manager records costs, stock and processing details. What was asked for stays as it was approved. */
function keep_items(array $old, $new): array {
  if (!is_array($new) || count($new) !== count($old)) throw new Denied('The items of this request cannot be changed now.');
  $new = clean_items($new);
  foreach ($old as $i => $o) {
    $x = clone $o;
    foreach (['actual', 'proc', 'fromStock'] as $k) if (isset($new[$i]->$k)) $x->$k = $new[$i]->$k;
    $old[$i] = $x;
  }
  return $old;
}
function check_amounts(stdClass $d): void {
  foreach (['amount','qty','price','total','value','cost','litres','odo','opening'] as $k)
    if (isset($d->$k) && $d->$k !== '' && (!is_numeric($d->$k) || $d->$k < 0)) throw new Denied('Amounts and quantities cannot be negative.');
}
function strip_costs(stdClass $d): void {
  foreach (is_array($d->items ?? null) ? $d->items : [] as $it) if ($it instanceof stdClass) unset($it->actual, $it->fromStock, $it->proc);
}
function need_concern(stdClass $d): void {
  $id = $d->concernId ?? null;
  if (!valid_id($id) || !doc_get('concerns', $id)) throw new Denied('Choose a concern.');
}

function write_set(stdClass $u, string $path, stdClass $d, int $rev): array {
  [$coll, $id, $reqId] = split_path($path);
  $old = doc_get($coll, $id); $admin = $u->role === 'admin';
  $no = new Denied("You don't have permission to save this.");
  if ($reqId !== null) {
    if ($old || !req_visible($u, doc_get('requests', $reqId))) throw $no;
    $t = trim((string) ($d->text ?? '')); if ($t === '') throw new Denied('Write a comment first.');
    $d = (object) ['by' => $u->id, 'at' => now_ms(), 'text' => mb_substr($t, 0, 1000)];
  } elseif ($coll === 'staff') {
    throw $no; // users are saved through user_save only
  } elseif ($coll === 'log') {
    if ($old) throw $no;
    $d = (object) ['at' => now_ms(), 'by' => $u->id, 'act' => mb_substr((string) ($d->act ?? ''), 0, 300), 'ref' => mb_substr((string) ($d->ref ?? ''), 0, 300)];
  } elseif ($coll === 'requests') {
    if ($old) throw $no; // existing requests change through update, which keeps their history
    if (($d->status ?? '') !== 'SUBMITTED') throw $no;
    if ($u->role === 'executive') {
      if ($u->concern === '' || ($d->concernId ?? '') !== $u->concern) throw new Denied('You can only request for your own concern.');
      if (empty($d->hod->scan->id)) throw new Denied('Attach the HOD signed copy first.');
    }
    need_concern($d);
    if (!preg_match('/^P2P-ADM-\d{4}-\d{4,}$/', (string) ($d->tid ?? ''))) throw $no;
    foreach (q("SELECT data FROM p2p_docs WHERE coll='requests' AND deleted=0 AND data LIKE ?", ['%"' . $d->tid . '"%']) as $r)
      if ((json_decode($r->data)->tid ?? '') === $d->tid) throw new Denied('This tracking ID is already used. Please submit again.');
    $in = $d; $d = new stdClass;
    foreach (['tid','hod','concernId','title','dept','priority','due','desc','items','status','hist'] as $k) $d->$k = $in->$k ?? null;
    check_scan($u, $d, null); clean_hod($u, $d, null); clean_body($d); strip_costs($d);
    $d->by = $u->id; $d->at = $d->updAt = $d->statusAt = now_ms(); $d->approved = 0; $d->actual = 0;
    $d->hist = merge_hist([], $d->hist ?? [], $u, 'SUBMITTED');
  } else {
    if (!$admin && ($old || !in_array($coll, MGR_CREATE, true) || $u->role !== 'manager')) throw $no;
    if (!$admin) check_amounts($d);
    if (in_array($coll, ['expenses','petty','moves','fuel','purchases'], true)) { $d->by = $old->by ?? $u->id; $d->at = $old->at ?? now_ms(); }
  }
  doc_put($coll, $id, $d, $rev);
  return [$coll, $id, $d];
}

function write_update(stdClass $u, string $path, stdClass $p, ?stdClass $base, int $rev): array {
  [$coll, $id, $reqId] = split_path($path);
  $no = new Denied("You don't have permission to save this.");
  $old = doc_get($coll, $id);
  if (!$old) throw new Denied('This record no longer exists.');
  if ($reqId !== null || $coll === 'log' || $coll === 'staff') throw $no;
  $keys = array_keys(get_object_vars($p)); $admin = $u->role === 'admin';
  if ($coll === 'requests') return update_request($u, $id, $old, $p, $keys, $rev);
  if (!$admin) {
    if ($u->role !== 'manager' || array_diff($keys, MGR_UPDATE[$coll] ?? [])) throw $no;
    if ($coll === 'bills' && !empty($old->paid)) throw new Denied('This bill is already paid.');
    if ($coll === 'items') { if (isset($p->price)) check_amounts((object) ['price' => $p->price]); } else check_amounts($p);
  }
  unset($p->by, $p->at);
  // Stock is applied as a change, so two people issuing at the same moment can't overwrite each other.
  if ($coll === 'items' && isset($p->qty, $base->qty)) {
    $delta = n($p->qty) - n($base->qty); $p->qty = round(n($old->qty ?? 0) + $delta, 4);
    if ($p->qty < 0 && $delta < 0 && !$admin) throw new Denied('Not enough in stock. Someone may have just issued it.');
  }
  $d = merge_into($old, $p);
  doc_put($coll, $id, $d, $rev);
  return [$coll, $id, $d];
}

function update_request(stdClass $u, string $id, stdClass $old, stdClass $p, array $keys, int $rev): array {
  $no = new Denied("You don't have permission to save this.");
  if (!req_visible($u, $old)) throw $no;
  $prev = json_decode(jenc($old)); $from = $old->status;
  if (!isset($p->status)) unset($p->status);
  $to = $p->status ?? $from; $own = $old->by === $u->id;
  $admin = $u->role === 'admin'; $mgr = $admin || $u->role === 'manager';
  $resubmit = $own && $from === 'MORE_INFO' && $to === 'SUBMITTED';
  $cancel = $own && in_array($from, ['SUBMITTED','MORE_INFO'], true) && $to === 'CANCELLED';
  if (isset($p->status) && $to === $from) throw new Denied('This request has already moved to this step. Please check it again.');
  if ($to !== $from && !$resubmit && !$cancel && !($mgr && in_array($to, TRANS[$from] ?? [], true)) && !($admin && $from === 'MORE_INFO' && $to === 'SUBMITTED'))
    throw new Denied('This request has already moved to another step. Please check it again.');
  if (!$admin) {
    $ok = ['updAt'];
    if ($mgr) $ok = array_diff(MGR_UPDATE['requests'], in_array($from, HOD_OPEN, true) ? [] : ['hod']);
    if ($resubmit) $ok = array_merge($ok, REQ_BODY);
    if ($cancel) $ok = array_merge($ok, ['status','statusAt','hist']);
    if ($own && in_array($from, HOD_OPEN, true)) $ok = array_merge($ok, ['hod','hist']);
    if (array_diff($keys, $ok)) throw $no;
  }
  if ($u->role === 'executive') {
    if (isset($p->concernId) && $p->concernId !== $u->concern) throw new Denied('You can only request for your own concern.');
    if (in_array('hod', $keys, true) && empty($p->hod->scan->id)) throw new Denied('Attach the HOD signed copy first.');
    if (isset($p->items)) strip_costs($p);
  }
  if (isset($p->concernId)) need_concern($p);
  if (isset($p->approved) && !($to === 'APPROVED' && $from !== 'APPROVED') && !$admin) throw $no;
  check_scan($u, $p, $prev); clean_hod($u, $p, $prev);
  if (property_exists($p, 'items') && !$admin && !$resubmit && !empty($old->items)) $p->items = keep_items($prev->items, $p->items);
  else clean_body($p);
  if ($to === 'APPROVED' && $from !== 'APPROVED') {
    if (empty((isset($p->hod) ? $p->hod : ($old->hod ?? null))->scan->id)) throw new Denied('HOD approval is needed first.');
    if ($u->limit > 0) { // with no approved amount, the estimate is what gets approved
      $amt = n($p->approved ?? 0) ?: n($old->est ?? 0);
      if ($amt <= 0) throw new Denied('Enter the approved budget.');
      if ($amt > $u->limit) throw new Denied('This is above your approval limit.');
    }
  }
  $hist = $p->hist ?? null; unset($p->hist, $p->by, $p->at, $p->tid, $p->statusAt);
  $d = merge_into($old, $p);
  $d->updAt = now_ms();
  if ($to !== $from) { $d->statusAt = $d->updAt; if (!$hist) $hist = [(object) ['note' => '']]; }
  $d->hist = merge_hist($prev->hist ?? [], $hist, $u, $to);
  doc_put('requests', $id, $d, $rev);
  return ['requests', $id, $d];
}

function write_delete(stdClass $u, string $path, int $rev): array {
  [$coll, $id] = split_path($path);
  if ($u->role !== 'admin' || in_array($coll, ['log','staff','cfg'], true)) throw new Denied('Only an Admin can delete this.');
  if ($coll === 'concerns') foreach (['requests','expenses','staff'] as $c)
    foreach (q('SELECT data FROM p2p_docs WHERE coll=? AND deleted=0', [$c]) as $r)
      if ((json_decode($r->data)->concernId ?? '') === $id) throw new Denied('This concern is in use. Mark it Inactive instead.');
  doc_del($coll, $id, $rev);
  return [$coll, $id, null];
}

/* ---------- backup in, backup out ---------- */
function export_all(stdClass $u): stdClass {
  $o = (object) ['app' => 'P2P Admin', 'format' => 2, 'exported' => gmdate('c'), 'owner' => q('SELECT id FROM p2p_users WHERE owner=1')->fetch()->id ?? null,
    'users' => q('SELECT id,name,login FROM p2p_users')->fetchAll(), 'cfg' => doc_get('cfg', 'app') ?? new stdClass, 'counters' => new stdClass, 'comments' => new stdClass];
  foreach (COLS as $c) $o->$c = [];
  foreach (q("SELECT k,v FROM p2p_meta WHERE k LIKE 'req-%'") as $r) $o->counters->{$r->k} = (int) $r->v;
  foreach (q('SELECT coll,id,data FROM p2p_docs WHERE deleted=0') as $r) {
    $d = json_decode($r->data); $d->id = $r->id;
    if ($r->coll === 'log' && !$u->owner) continue;
    if (in_array($r->coll, COLS, true)) $o->{$r->coll}[] = $d;
    elseif (preg_match('#^requests/(.+)/comments$#', $r->coll, $m)) $o->comments->{$m[1]}[] = $d;
  }
  return $o;
}
/* Loads a backup file. Returns how many records went in. Runs once, from the installer. */
function import_all(stdClass $b, int $rev): int {
  if (($b->app ?? '') !== 'P2P Admin') throw new Denied('This is not a P2P Admin backup file.');
  $c = 0;
  $put = function (string $coll, $d) use ($rev, &$c) { if (!$d instanceof stdClass || !valid_id($d->id ?? null)) return; $id = $d->id; unset($d->id); doc_put($coll, $id, $d, $rev); $c++; };
  if (($b->cfg ?? null) instanceof stdClass) doc_put('cfg', 'app', $b->cfg, $rev);
  $names = [];
  foreach ($b->users ?? [] as $x) if (valid_id($x->id ?? null)) $names[$x->id] = $x;
  foreach (COLS as $coll) foreach ($b->$coll ?? [] as $d) {
    if ($coll === 'staff' && $d instanceof stdClass && valid_id($d->id ?? null)) {
      $x = $names[$d->id] ?? null;
      $d->name = $d->name ?? $x->name ?? (($d->title ?? '') ?: 'User'); $d->login = '';
      $names[$d->id] = (object) ['id' => $d->id, 'name' => $d->name];
    }
    $put($coll, $d);
  }
  foreach ($b->comments ?? [] as $rid => $list) if (valid_id((string) $rid)) foreach ($list as $d) $put("requests/$rid/comments", $d);
  foreach ($names as $x) if (($b->owner ?? null) !== $x->id) q('INSERT IGNORE INTO p2p_users (id,name,created) VALUES (?,?,?)', [$x->id, mb_substr((string) $x->name, 0, 120), now_ms()]);
  foreach ($b->counters ?? [] as $k => $v) if (preg_match('/^req-\d{4}$/', (string) $k)) q('REPLACE INTO p2p_meta (k,v) VALUES (?,?)', [$k, (string) (int) $v]);
  return $c;
}
