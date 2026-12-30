<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';
if (!installed()) { header('Location: install.php'); exit; }
session_begin();
$u = current_user();
if (!$u) { header('Location: login.php'); exit; }
$nonce = bin2hex(random_bytes(12));
security_headers("default-src 'none'; script-src 'self' 'nonce-$nonce'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=utf-8');
$me = json_encode(['id' => $u->id, 'name' => $u->name, 'login' => $u->login, 'owner' => $u->owner, 'csrf' => $_SESSION['csrf'], 'verify' => verify_on(), 'mail' => $u->owner ? mail_info() : null], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE);
$v = filemtime(__DIR__ . '/host.js');
$html = str_replace('<script>', "<script nonce=\"$nonce\">", (string) file_get_contents(__DIR__ . '/app/app.html'));
echo preg_replace('#</head>#', "<script nonce=\"$nonce\">window.P2P=" . addcslashes($me, '\\$') . ";</script><script src=\"host.js?v=$v\"></script></head>", $html, 1);
