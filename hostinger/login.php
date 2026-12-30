<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php'; require __DIR__ . '/inc/page.php';
if (!installed()) { header('Location: install.php'); exit; }
session_begin();
if (current_user()) { header('Location: index.php'); exit; }
$err = ''; $note = ''; $login = '';
/* Lost main admin password: put the new one in inc/reset.txt with File Manager, then open this page. */
$rf = __DIR__ . '/inc/reset.txt';
if (is_file($rf)) {
  $p = trim((string) file_get_contents($rf));
  if (strlen($p) < 8 || strlen($p) > 72) $err = 'inc/reset.txt needs a password of 8 to 72 characters.';
  elseif (!unlink($rf)) $err = 'Please delete inc/reset.txt and try again.';
  else { q('UPDATE p2p_users SET pass=?, sver=sver+1 WHERE owner=1', [password_hash($p, PASSWORD_DEFAULT)]); $note = 'The main admin password was changed.'; }
}
if (empty($_SESSION['lt'])) $_SESSION['lt'] = bin2hex(random_bytes(16));
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $login = mb_strtolower(trim((string) ($_POST['login'] ?? ''))); $pass = (string) ($_POST['password'] ?? '');
  $ip = $_SERVER['REMOTE_ADDR'] ?? ''; $since = now_ms() - 900000;
  $kl = hash('sha256', "l|$login|$ip"); $ki = hash('sha256', "i|$ip");
  q('DELETE FROM p2p_attempts WHERE at<?', [$since]);
  $cnt = fn($k) => (int) q('SELECT COUNT(*) c FROM p2p_attempts WHERE k=?', [$k])->fetch()->c;
  if (!hash_equals($_SESSION['lt'], (string) ($_POST['t'] ?? ''))) $err = 'Please try again.';
  elseif ($cnt($kl) >= 8 || $cnt($ki) >= 60) $err = 'Too many tries. Please wait 15 minutes.';
  else {
    $u = q('SELECT id,name,login,owner,sver,pass FROM p2p_users WHERE login=? AND pass IS NOT NULL', [$login])->fetch();
    // An unknown username takes as long as a wrong password, so the reply time doesn't tell which usernames exist.
    $good = $u ? password_verify($pass, $u->pass) : (bool) password_hash(hash('sha256', $pass), PASSWORD_DEFAULT);
    if (!$u || !$good) { q('INSERT INTO p2p_attempts (k,at) VALUES (?,?),(?,?)', [$kl, now_ms(), $ki, now_ms()]); $err = 'The email, username or password is not right.'; }
    elseif (!with_role($u)) $err = 'Your access has been turned off. Please contact an admin.';
    else {
      session_regenerate_id(true); q('DELETE FROM p2p_attempts WHERE k=?', [$kl]);
      if (needs_verify($u)) { // right password, but the email is not verified yet: no access until the code is entered
        $_SESSION = ['pend' => $u->id, 'sver' => (int) $u->sver, 'pt' => now_ms(), 'vt' => bin2hex(random_bytes(24))];
        $c = code_row($u->id); // signing in again soon keeps the code that is already in the inbox
        if (empty($c->h) || now_ms() - $c->s > CODE_GAP) try { send_code($u->id); } catch (Denied $e) { $_SESSION['err'] = $e->getMessage(); }
        header('Location: verify.php'); exit;
      }
      sign_in_session($u);
      header('Location: index.php'); exit;
    }
  }
}
page('Sign in', '<main class="card"><img src="logo.png" alt="P2P"><h1>P2P Admin</h1><p>Sign in to continue.</p>' . ($note ? '<div class="ok">' . h($note) . '</div>' : '') .
  '<form method="post"><input type="hidden" name="t" value="' . h($_SESSION['lt']) . '"><label>Email or username<input name="login" autocomplete="username" autocapitalize="none" required value="' . h($login) . '"></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label>' .
  ($err ? '<div class="err" role="alert">' . h($err) . '</div>' : '') . '<button>Sign in</button></form></main>');
