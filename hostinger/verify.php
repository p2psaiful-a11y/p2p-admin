<?php
declare(strict_types=1);
/* Second step of the first sign-in: the code sent by email. Reached only after the right password. */
require __DIR__ . '/inc/lib.php'; require __DIR__ . '/inc/page.php';
if (!installed()) { header('Location: install.php'); exit; }
session_begin();
if (current_user()) { header('Location: index.php'); exit; }
$id = (string) ($_SESSION['pend'] ?? '');
$u = $id !== '' && now_ms() - ($_SESSION['pt'] ?? 0) < 1800000 ? q('SELECT id,name,login,owner,sver FROM p2p_users WHERE id=? AND pass IS NOT NULL', [$id])->fetch() : null;
if (!$u || (int) $u->sver !== (int) ($_SESSION['sver'] ?? 0) || !with_role($u)) { $_SESSION = []; header('Location: login.php'); exit; }
$err = (string) ($_SESSION['err'] ?? ''); $note = ''; unset($_SESSION['err']);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $do = (string) ($_POST['do'] ?? '');
  if (!hash_equals((string) $_SESSION['vt'], (string) ($_POST['t'] ?? ''))) $err = 'Please try again.';
  elseif ($do === 'back') { $_SESSION = []; header('Location: login.php'); exit; }
  elseif ($do === 'send') { try { send_code($u->id); $err = ''; $note = 'A new code was sent.'; } catch (Denied $e) { $err = $e->getMessage(); } }
  else $err = (string) check_code($u->id, preg_replace('/\D/', '', (string) ($_POST['code'] ?? '')));
}
if (!needs_verify($u)) { // verified just now, by an admin, or the check was turned off
  session_regenerate_id(true); sign_in_session($u);
  header('Location: index.php'); exit;
}
$email = (string) (doc_get('staff', $u->id)->email ?? ''); $t = '<input type="hidden" name="t" value="' . h($_SESSION['vt']) . '">';
$btn = fn(string $do, string $label) => '<form method="post">' . $t . '<button class="link" name="do" value="' . $do . '">' . $label . '</button></form>';
page('Verify your email', '<main class="card"><img src="logo.png" alt="P2P"><h1>Verify your email</h1>' .
  ($email !== '' ? '<p>Enter the 6-digit code sent to <b>' . h(mask_email($email)) . '</b>. If you don\'t see it, look in the spam folder. You do this only once.</p>' : '') . ($note ? '<div class="ok">' . h($note) . '</div>' : '') .
  ($email !== '' ? '<form method="post">' . $t . '<label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9" required autofocus></label>' : '') .
  ($err ? '<div class="err" role="alert">' . h($err) . '</div>' : '') . ($email !== '' ? '<button>Verify and sign in</button></form>' . $btn('send', 'Send a new code') : '') . $btn('back', 'Sign in with another account') . '</main>');
