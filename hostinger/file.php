<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';
/* Sends an attached scan, only to someone who may see the request it belongs to. */
session_begin();
$u = installed() ? current_user() : null; session_write_close();
if ($u && isset($_GET['pad'])) { header('Content-Type: application/pdf'); header('Cache-Control: private, max-age=86400'); readfile(__DIR__ . '/app/pad.pdf'); exit; } // company letterhead: signed-in users only
if ($u && isset($_GET['avatar'])) { // profile photos: any signed-in user, like names
  $a = valid_id($_GET['avatar']) ? doc_get('avatars', $_GET['avatar']) : null; $path = __DIR__ . '/storage/' . ($a->f ?? '');
  if (!$a || !valid_id($a->f ?? null) || !is_file($path)) { http_response_code(404); exit; }
  header('X-Content-Type-Options: nosniff'); header("Content-Security-Policy: default-src 'none'"); header('Cache-Control: private, max-age=86400');
  header('Content-Type: image/jpeg'); header('Content-Length: ' . filesize($path)); readfile($path); exit;
}
$id = $_GET['id'] ?? '';
$f = $u && valid_id($id) ? q('SELECT * FROM p2p_files WHERE id=?', [$id])->fetch() : null;
$ok = $f && ($u->role !== 'executive' || $f->by_id === $u->id);
if ($f && !$ok) foreach (q("SELECT data FROM p2p_docs WHERE coll='requests' AND deleted=0 AND data LIKE ?", ['%"' . $id . '"%']) as $r) {
  $d = json_decode($r->data); if (($d->hod->scan->id ?? '') === $id && req_visible($u, $d)) { $ok = true; break; }
}
$path = __DIR__ . '/storage/' . ($f->id ?? '');
if (!$ok || !is_file($path)) { http_response_code(404); header('Content-Type: text/plain'); exit('File not found.'); }
header('X-Content-Type-Options: nosniff'); header('X-Frame-Options: SAMEORIGIN'); header('Cache-Control: private, max-age=3600');
if ($f->type !== 'application/pdf') header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
header('Content-Type: ' . $f->type); header('Content-Length: ' . filesize($path));
header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode($f->name));
readfile($path);
