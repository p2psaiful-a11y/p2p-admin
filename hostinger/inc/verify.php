<?php
declare(strict_types=1);
/* Email verification: a new user enters a code sent to their email before the first sign-in goes through.
   The mailbox used for sending is in inc/mailbox.php, written from Settings. Never overwrite that file in an update. */
const CODE_TTL = 600000;    // a code works for 10 minutes
const CODE_TRIES = 5;       // wrong tries before a code stops working
const CODE_GAP = 60000;     // wait between two emails
const CODE_PER_HOUR = 5;    // emails per user

function verify_on(): bool { return meta('verify') === '1'; }
/* The main admin is never asked, so a mailbox problem can't lock everyone out. */
function needs_verify(stdClass $u): bool { return !$u->owner && verify_on() && empty(doc_get('staff', $u->id)->mailOk); }
function clean_email(string $s): string {
  $s = mb_strtolower(trim($s));
  if ($s !== '' && (strlen($s) > 120 || !preg_match('/^[a-z0-9._%+-]+@[a-z0-9.-]+$/', $s) || !filter_var($s, FILTER_VALIDATE_EMAIL))) throw new Denied('This email address does not look right.');
  return $s;
}
function mask_email(string $e): string { [$a, $d] = explode('@', $e, 2); return substr($a, 0, strlen($a) > 3 ? 2 : 1) . '•••@' . $d; }

function code_key(string $uid): string { return 'code-' . substr(hash('sha256', $uid), 0, 32); }
function code_hash(string $uid, string $email, string $code): string {
  return hash_hmac('sha256', "$uid|$email|$code", 'p2p-code|' . (require __DIR__ . '/config.php')['pass']);
}
function code_row(string $uid): stdClass { return json_decode(meta(code_key($uid)) ?? '{}') ?: new stdClass; }
function code_save(string $uid, stdClass $c): void { q('REPLACE INTO p2p_meta (k,v) VALUES (?,?)', [code_key($uid), jenc($c)]); }
function code_clear(string $uid): void { q('DELETE FROM p2p_meta WHERE k=?', [code_key($uid)]); }

function code_text(string $uid, string $code): string {
  $name = q('SELECT name FROM p2p_users WHERE id=?', [$uid])->fetch()->name ?? '';
  return "Hello $name,\n\nUse this code to finish signing in to P2P Admin:\n\n$code\n\nThe code works for 10 minutes. If you did not try to sign in, please tell your admin.\n\nP2P Admin";
}
/* Emails a new code. Throws Denied with a message for the person when it can't. */
function send_code(string $uid): void {
  $email = (string) (doc_get('staff', $uid)->email ?? '');
  if ($email === '') throw new Denied('Your account has no email address yet. Please ask your admin to add it.');
  $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
  // The place is taken before sending, so clicking twice can't send twice.
  $no = tx(function () use ($uid, $email, $code) {
    $c = code_row($uid); $t = now_ms();
    if ($t - ($c->w ?? 0) > 3600000) { $c->w = $t; $c->c = 0; }
    if ($t - ($c->s ?? 0) < CODE_GAP) return 'A code was sent a moment ago. Please wait one minute before asking for another.';
    if ($c->c >= CODE_PER_HOUR) return 'Too many codes were sent. Please try again in an hour, or ask your admin.';
    $c->h = code_hash($uid, $email, $code); $c->x = $t + CODE_TTL; $c->n = 0; $c->s = $t; $c->c++;
    code_save($uid, $c); return null;
  });
  if ($no) throw new Denied($no);
  try {
    send_mail($email, 'Your P2P Admin sign-in code', code_text($uid, $code));
  } catch (Throwable $e) {
    error_log('P2P Admin mail: ' . $e->getMessage());
    tx(function () use ($uid) { $c = code_row($uid); unset($c->h); $c->s = 0; $c->c--; code_save($uid, $c); });
    throw new Denied('The code could not be emailed. Please try again, or ask your admin.');
  }
}
/* Checks a code and marks the email as verified. Returns an error message, or null when it is right. */
function check_code(string $uid, string $code): ?string {
  return tx(function (int $rev) use ($uid, $code) {
    $c = code_row($uid); $s = doc_get('staff', $uid);
    if (!$s || empty($c->h) || now_ms() > $c->x || $c->n >= CODE_TRIES) return 'This code no longer works. Please send a new one.';
    if (!hash_equals($c->h, code_hash($uid, (string) ($s->email ?? ''), $code))) {
      $c->n++; code_save($uid, $c);
      return $c->n >= CODE_TRIES ? 'This code no longer works. Please send a new one.' : 'The code is not right. Please check it and try again.';
    }
    code_clear($uid); $s->mailOk = true; doc_put('staff', $uid, $s, $rev);
    doc_put('log', new_id('l'), (object) ['at' => now_ms(), 'by' => $uid, 'act' => 'Verified email', 'ref' => (string) $s->email], $rev);
    return null;
  });
}

/* ---------- sending ---------- */
function mailbox(): ?array { $f = __DIR__ . '/mailbox.php'; return is_file($f) ? require $f : null; }
/* What the settings page shows. The password never leaves the server. */
function mail_info(): array {
  $m = mailbox();
  return ['on' => verify_on(), 'ready' => (bool) $m, 'host' => $m['host'] ?? 'smtp.hostinger.com', 'port' => $m['port'] ?? 465, 'user' => $m['user'] ?? '', 'name' => $m['name'] ?? 'P2P Admin'];
}
function mailbox_save(array $m): void {
  $f = __DIR__ . '/mailbox.php'; $tmp = __DIR__ . '/mailbox.tmp.php';
  if (file_put_contents($tmp, "<?php\nreturn " . var_export($m, true) . ";\n") === false) throw new RuntimeException('mailbox not written');
  @chmod($tmp, 0600);
  if (!rename($tmp, $f)) throw new RuntimeException('mailbox not written');
  if (function_exists('opcache_invalidate')) @opcache_invalidate($f, true);
}
/* Sends one email, as plain text and as simple HTML (mail filters trust that more than a lone encoded text), through the mailbox's own mail server, always encrypted. */
function send_mail(string $to, string $subject, string $text, ?array $m = null): void {
  $m ??= mailbox(); if (!$m) throw new Denied('No mailbox is set up for sending.');
  $ssl = (int) $m['port'] === 465;
  $s = @stream_socket_client(($ssl ? 'ssl://' : 'tcp://') . $m['host'] . ':' . (int) $m['port'], $no, $msg, 12, STREAM_CLIENT_CONNECT,
    stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $m['host']]]));
  if (!$s) throw new Denied('Could not reach the mail server. Check the server name and port.');
  try {
    stream_set_timeout($s, 12);
    $cmd = function (?string $line, array $ok, string $fail) use ($s): string {
      if ($line !== null) fwrite($s, $line . "\r\n");
      $all = '';
      do { $r = fgets($s, 1024); if ($r === false) throw new Denied('The mail server did not answer.'); $all .= $r; } while (($r[3] ?? '') === '-');
      if (!in_array((int) substr($r, 0, 3), $ok, true)) { error_log('P2P Admin mail server: ' . trim($r)); throw new Denied($fail); }
      return $all;
    };
    $bad = 'The mail server refused the message.';
    $from = $m['user']; $dom = substr(strrchr($from, '@'), 1);
    $cmd(null, [220], $bad); $cmd("EHLO $dom", [250], $bad);
    if (!$ssl) {
      $cmd('STARTTLS', [220], 'This mail server does not offer a secure connection.');
      if (!@stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new Denied('A secure connection to the mail server failed.');
      $cmd("EHLO $dom", [250], $bad);
    }
    $cmd('AUTH LOGIN', [334], $bad); $cmd(base64_encode($from), [334], $bad);
    $cmd(base64_encode($m['pass']), [235], 'The mailbox address or its password is not right.');
    $cmd("MAIL FROM:<$from>", [250], $bad); $cmd("RCPT TO:<$to>", [250, 251], 'The mail server refused this email address.');
    $cmd('DATA', [354], $bad);
    $enc = fn(string $x) => preg_match('/^[A-Za-z0-9 -]+$/', $x) ? $x : '=?UTF-8?B?' . base64_encode($x) . '?=';
    $part = fn(string $type, string $x) => "Content-Type: text/$type; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n" . preg_replace('/^\./m', '=2E', quoted_printable_encode(str_replace("\n", "\r\n", $x))) . "\r\n";
    $html = '<!DOCTYPE html><html lang="en"><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0a0a0a">' .
      implode('', array_map(fn($p) => preg_match('/^\d{6}$/', $p) ? "<p style=\"font-size:26px;font-weight:bold;letter-spacing:4px\">$p</p>" : '<p>' . h($p) . '</p>', explode("\n\n", $text))) . '</body></html>';
    $b = 'p2p' . bin2hex(random_bytes(12));
    $cmd(implode("\r\n", ['Date: ' . date('r'), 'From: ' . $enc($m['name']) . " <$from>", "To: <$to>", 'Subject: ' . $enc($subject), 'Message-ID: <' . bin2hex(random_bytes(16)) . "@$dom>",
      'Auto-Submitted: auto-generated', 'MIME-Version: 1.0', "Content-Type: multipart/alternative; boundary=\"$b\"", '', "--$b", $part('plain', $text) . "--$b", $part('html', $html) . "--$b--"]) . "\r\n.", [250], $bad);
    fwrite($s, "QUIT\r\n");
  } finally { fclose($s); }
}
