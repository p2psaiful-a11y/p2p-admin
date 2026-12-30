<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';
security_headers("default-src 'none'");
header('Content-Type: application/json; charset=utf-8');
function out($v, int $code = 200): never { http_response_code($code); echo jenc($v); exit; }
if (!installed()) out(['error' => 'Not installed'], 503);

try {
  session_begin();
  $u = current_user(); $csrf = $_SESSION['csrf'] ?? '';
  $a = (string) ($_GET['a'] ?? '');
  if (!$u) out(['error' => 'Please sign in again.', 'code' => 'signed_out'], 401);
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || $csrf === '' || !hash_equals($csrf, (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) out(['error' => 'Please reload the page.'], 403);
  if ($a !== 'account' && $a !== 'logout') session_write_close();

  if ($a === 'upload') out(upload($u));
  if ($a === 'avatar') out(avatar($u));
  $raw = (string) file_get_contents('php://input');
  if (strlen($raw) > 524288) throw new Denied('This record is too large.');
  $in = json_decode($raw === '' ? '{}' : $raw, false, 40);
  if (!$in instanceof stdClass) throw new Denied('The request could not be read.');

  switch ($a) {
    case 'sync': out(sync($u, $in));
    case 'set': case 'update': case 'delete':
      $path = (string) ($in->path ?? ''); $data = $in->data ?? null;
      if ($a !== 'delete' && !$data instanceof stdClass) throw new Denied('Nothing to save.');
      out(tx(function (int $rev) use ($a, $u, $path, $data, $in) {
        [$c, $id, $d] = match ($a) {
          'set' => write_set($u, $path, $data, $rev),
          'update' => write_update($u, $path, $data, ($in->base ?? null) instanceof stdClass ? $in->base : null, $rev),
          'delete' => write_delete($u, $path, $rev),
        };
        $v = $d === null ? null : (str_contains($c, '/') ? $d : view_doc($u, $c, $id, $d));
        return ['c' => $c, 'id' => $id, 'rev' => $rev, 'd' => $v];
      }));
    case 'nexttid':
      out(['tid' => tx(function () {
        $y = date('Y'); $k = "req-$y"; $max = (int) meta($k);
        if (!$max) foreach (q("SELECT data FROM p2p_docs WHERE coll='requests' AND deleted=0") as $r) if (preg_match("/-$y-(\d+)$/", (string) (json_decode($r->data)->tid ?? ''), $m)) $max = max($max, (int) $m[1]);
        q('REPLACE INTO p2p_meta (k,v) VALUES (?,?)', [$k, (string) ++$max]);
        return sprintf('P2P-ADM-%s-%04d', $y, $max);
      })]);
    case 'names': {
      $o = new stdClass;
      foreach (q('SELECT id,name FROM p2p_users') as $r) $o->{$r->id} = ['name' => $r->name];
      out($o);
    }
    case 'user_save': out(user_save($u, $in));
    case 'user_remove': {
      $id = (string) ($in->id ?? '');
      if ($u->role !== 'admin' || $id === $u->id) throw new Denied('Only an Admin can remove a user.');
      $photo = doc_get('avatars', $id)->f ?? null;
      $r = tx(function (int $rev) use ($id) {
        if (q('SELECT owner FROM p2p_users WHERE id=?', [$id])->fetch()?->owner) throw new Denied('The main admin cannot be removed.');
        q('UPDATE p2p_users SET login=NULL, pass=NULL, sver=sver+1 WHERE id=?', [$id]);
        doc_del('staff', $id, $rev); doc_del('avatars', $id, $rev);
        return ['c' => 'staff', 'id' => $id, 'rev' => $rev, 'd' => null];
      });
      drop_photo($photo); out($r);
    }
    case 'account': out(account($u, $in));
    case 'logout': $_SESSION = []; session_destroy(); out(['ok' => 1]);
    case 'backup': if ($u->role !== 'admin') throw new Denied('Only an Admin can download a backup.'); out(export_all($u));
  }
  out(['error' => 'Unknown action'], 404);
} catch (Denied $e) { out(['error' => $e->getMessage(), 'code' => 'denied'], 422); }
catch (Throwable $e) { error_log('P2P Admin: ' . $e); out(['error' => "Couldn't save. Please try again.", 'code' => 'unavailable'], 500); }

function sync(stdClass $u, stdClass $in): array {
  $rev = (int) meta('rev');
  $scope = md5(meta('epoch') . "|{$u->id}|{$u->role}|{$u->concern}|" . (int) $u->owner);
  $full = ($in->scope ?? '') !== $scope; $since = $full ? 0 : (int) ($in->since ?? 0);
  $o = ['rev' => $rev, 'scope' => $scope, 'full' => $full, 'docs' => []];
  if ($full || $rev > $since) {
    foreach (q('SELECT coll,id,data,rev,deleted FROM p2p_docs WHERE rev>?' . ($full ? ' AND deleted=0' : ''), [$since]) as $r) {
      if (str_contains($r->coll, '/')) continue;
      $d = $r->deleted ? null : view_doc($u, $r->coll, $r->id, json_decode($r->data));
      if ($d === null && $full) continue;
      $o['docs'][] = [$r->coll, $r->id, (int) $r->rev, $d];
    }
  }
  $rid = $in->comments ?? null;
  if (valid_id($rid)) {
    $o['comments'] = [];
    if (req_visible($u, doc_get('requests', $rid)))
      foreach (q('SELECT id,data,rev FROM p2p_docs WHERE coll=? AND deleted=0', ["requests/$rid/comments"]) as $r) $o['comments'][] = [$r->id, (int) $r->rev, json_decode($r->data)];
  }
  return $o;
}
function upload(stdClass $u): array {
  $f = $_FILES['file'] ?? null;
  if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) throw new Denied("Couldn't upload the file. It may be too large.");
  if ($f['size'] > 31457280) throw new Denied('This file is too large (max 30 MB).');
  $type = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
  if (!in_array($type, ['image/jpeg','image/png','image/webp','image/gif','application/pdf'], true)) throw new Denied('Please attach a photo (JPG/PNG) or a PDF.');
  if ($u->role === 'executive' && (int) q('SELECT COUNT(*) c FROM p2p_files WHERE by_id=? AND at>?', [$u->id, now_ms() - 86400000])->fetch()->c >= 50) throw new Denied('Too many files today. Please try again tomorrow.');
  $id = new_id('f');
  if (!move_uploaded_file($f['tmp_name'], __DIR__ . "/storage/$id")) throw new RuntimeException('storage folder is not writable');
  q('INSERT INTO p2p_files (id,name,type,size,by_id,at) VALUES (?,?,?,?,?,?)', [$id, mb_substr(basename((string) $f['name']), 0, 190), $type, $f['size'], $u->id, now_ms()]);
  return ['id' => $id, 'url' => "file.php?id=$id", 'contentType' => $type, 'sizeBytes' => (int) $f['size']];
}
/* Profile photo of the signed-in user. The page sends a small square JPEG; no file means remove the photo. */
function avatar(stdClass $u): array {
  $f = $_FILES['file'] ?? null; $new = null;
  if ($f) {
    if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) throw new Denied("Couldn't upload the photo. Please try again.");
    $i = $f['size'] <= 512000 ? @getimagesize($f['tmp_name']) : false;
    if (!$i || $i[2] !== IMAGETYPE_JPEG || $i[0] > 1024 || $i[1] > 1024) throw new Denied('This photo could not be used. Please choose another one.');
    $new = new_id('a');
    if (!move_uploaded_file($f['tmp_name'], __DIR__ . "/storage/$new")) throw new RuntimeException('storage folder is not writable');
  }
  try {
    [$old, $r] = tx(function (int $rev) use ($u, $new) {
      $old = doc_get('avatars', $u->id)->f ?? null; $d = $new ? (object) ['f' => $new, 'at' => now_ms()] : null;
      if ($d) doc_put('avatars', $u->id, $d, $rev); else doc_del('avatars', $u->id, $rev);
      return [$old, ['c' => 'avatars', 'id' => $u->id, 'rev' => $rev, 'd' => $d]];
    });
  } catch (Throwable $e) { drop_photo($new); throw $e; }
  drop_photo($old);
  return $r;
}
function drop_photo(?string $f): void { if (valid_id($f)) @unlink(__DIR__ . "/storage/$f"); }
function clean_login(string $s): string {
  $s = mb_strtolower(trim($s));
  if (!preg_match('/^[a-z0-9._@+-]{3,120}$/', $s)) throw new Denied('Use an email, or a username of 3 or more letters and numbers without spaces.');
  return $s;
}
function login_free(string $login, string $id): void { if (q('SELECT 1 FROM p2p_users WHERE login=? AND id<>?', [$login, $id])->fetch()) throw new Denied('Another user already has this email or username.'); }
function user_save(stdClass $u, stdClass $in): array {
  if ($u->role !== 'admin') throw new Denied('Only an Admin can manage users.');
  $name = trim((string) ($in->name ?? '')); $login = clean_login((string) ($in->login ?? '')); $pw = (string) ($in->password ?? '');
  $role = (string) ($in->role ?? ''); $cid = (string) ($in->concernId ?? '');
  if ($name === '') throw new Denied('Enter the name.');
  if (!in_array($role, ['admin','manager','executive'], true)) throw new Denied('Choose a role.');
  if ($role === 'executive' && (!valid_id($cid) || !doc_get('concerns', $cid))) throw new Denied("Choose the executive's concern.");
  if ($pw !== '') check_password_rule($pw);
  return tx(function (int $rev) use ($u, $in, $name, $login, $pw, $role, $cid) {
    $id = (string) ($in->id ?? ''); $row = $id !== '' ? q('SELECT owner,pass FROM p2p_users WHERE id=?', [$id])->fetch() : null;
    if ($id !== '' && !$row) throw new Denied('This user no longer exists.');
    if ($row && $row->owner) throw new Denied('The main admin changes their own details from My account.');
    if ($id === $u->id) throw new Denied('Change your own details from My account.');
    if ($pw === '' && (!$row || $row->pass === null)) throw new Denied('Set a password for this user.');
    login_free($login, $id);
    $hash = $pw !== '' ? password_hash($pw, PASSWORD_DEFAULT) : null;
    if (!$row) { $id = new_id('u'); q('INSERT INTO p2p_users (id,name,login,pass,created) VALUES (?,?,?,?,?)', [$id, mb_substr($name, 0, 120), $login, $hash, now_ms()]); }
    else {
      q('UPDATE p2p_users SET name=?, login=? WHERE id=?', [mb_substr($name, 0, 120), $login, $id]);
      if ($hash) q('UPDATE p2p_users SET pass=?, sver=sver+1 WHERE id=?', [$hash, $id]);
    }
    $s = doc_get('staff', $id); $ex = $role === 'executive';
    $d = (object) ['name' => mb_substr($name, 0, 120), 'login' => $login, 'role' => $role, 'concernId' => $ex ? $cid : '', 'dept' => mb_substr((string) ($in->dept ?? ''), 0, 120) ?: ($ex ? '' : 'Admin'),
      'title' => mb_substr((string) ($in->title ?? ''), 0, 120), 'approvalLimit' => $role === 'manager' ? max(0, n($in->approvalLimit ?? 0)) : 0, 'active' => ($in->active ?? true) !== false, 'at' => $s->at ?? now_ms()];
    doc_put('staff', $id, $d, $rev);
    return ['c' => 'staff', 'id' => $id, 'rev' => $rev, 'd' => $d];
  });
}
function account(stdClass $u, stdClass $in): array {
  $row = q('SELECT pass FROM p2p_users WHERE id=?', [$u->id])->fetch();
  if (!password_verify((string) ($in->current ?? ''), (string) $row->pass)) throw new Denied('Your current password is not right.');
  $name = trim((string) ($in->name ?? '')); $login = clean_login((string) ($in->login ?? '')); $pw = (string) ($in->password ?? '');
  if ($name === '') throw new Denied('Enter your name.');
  if ($pw !== '') check_password_rule($pw);
  tx(function (int $rev) use ($u, $name, $login, $pw) {
    login_free($login, $u->id);
    q('UPDATE p2p_users SET name=?, login=? WHERE id=?', [mb_substr($name, 0, 120), $login, $u->id]);
    if ($pw !== '') q('UPDATE p2p_users SET pass=?, sver=sver+1 WHERE id=?', [password_hash($pw, PASSWORD_DEFAULT), $u->id]);
    if ($s = doc_get('staff', $u->id)) { $s->name = $name; $s->login = $login; doc_put('staff', $u->id, $s, $rev); }
  });
  if ($pw !== '') $_SESSION['sver'] = $u->sver + 1; // same session id: a sync running right now must not lose it
  return ['ok' => 1];
}
