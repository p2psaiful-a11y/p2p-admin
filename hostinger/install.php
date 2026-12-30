<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php'; require __DIR__ . '/inc/page.php';
if (installed()) { header('Location: login.php'); exit; }
$err = ''; $p = fn(string $k, string $d = '') => trim((string) ($_POST[$k] ?? $d));
$seed = __DIR__ . '/inc/import.json'; $problems = [];
if (PHP_VERSION_ID < 80100) $problems[] = 'PHP 8.1 or newer is needed. Change it in hPanel under PHP Configuration.';
foreach (['pdo_mysql','mbstring','fileinfo'] as $x) if (!extension_loaded($x)) $problems[] = "The PHP extension $x is off. Turn it on in hPanel under PHP Configuration.";
foreach (['inc','storage'] as $x) if (!is_writable(__DIR__ . "/$x")) $problems[] = "The folder $x is not writable.";
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$problems) {
  try {
    $c = ['host' => $p('host') ?: 'localhost', 'name' => $p('db'), 'user' => $p('user'), 'pass' => (string) ($_POST['dbpass'] ?? '')];
    if (!preg_match('/^[\w.:-]+$/', $c['host']) || !preg_match('/^[\w-]+$/', $c['name'])) throw new Denied('Check the database name.');
    $login = mb_strtolower($p('login')); $pw = (string) ($_POST['password'] ?? '');
    if ($p('name') === '') throw new Denied('Enter your name.');
    if (!preg_match('/^[a-z0-9._@+-]{3,120}$/', $login)) throw new Denied('Enter your email, or a username without spaces.');
    check_password_rule($pw);
    $src = null;
    if (($_FILES['backup']['error'] ?? 4) === UPLOAD_ERR_OK) $src = $_FILES['backup']['tmp_name']; elseif (is_file($seed)) $src = $seed;
    $b = $src ? json_decode((string) file_get_contents($src)) : null;
    if ($src && !$b instanceof stdClass) throw new Denied('The backup file could not be read.');
    try { db(connect($c)); } catch (PDOException) { throw new Denied('Could not open the database. Check the database name, username and password in hPanel.'); }
    create_tables();
    if (q('SELECT 1 FROM p2p_users LIMIT 1')->fetch()) throw new Denied('This database already holds P2P Admin data. Use an empty database.');
    q("INSERT IGNORE INTO p2p_meta (k,v) VALUES ('rev','1'),('epoch',?)", [new_id()]);
    $count = tx(function (int $rev) use ($b, $login, $pw, $p) {
      $n = $b ? import_all($b, $rev) : 0;
      $id = valid_id($b->owner ?? null) ? $b->owner : new_id('u');
      q('INSERT INTO p2p_users (id,name,login,pass,owner,created) VALUES (?,?,?,?,1,?)', [$id, mb_substr($p('name'), 0, 120), $login, password_hash($pw, PASSWORD_DEFAULT), now_ms()]);
      return $n;
    });
    $tmp = __DIR__ . '/inc/config.tmp.php';
    if (file_put_contents($tmp, "<?php\nreturn " . var_export($c, true) . ";\n") === false || !rename($tmp, __DIR__ . '/inc/config.php')) throw new RuntimeException('config not written');
    @chmod(__DIR__ . '/inc/config.php', 0600);
    if (is_file($seed)) @unlink($seed);
    page('Ready', '<main class="card"><img src="logo.png" alt="P2P"><h1>P2P Admin is ready</h1><div class="ok">' . ($count ? "$count records were brought over." : 'It starts empty.') . '</div><a class="btn" href="login.php">Sign in</a></main>');
  } catch (Denied $e) { $err = $e->getMessage(); }
  catch (Throwable $e) { error_log('P2P Admin install: ' . $e); $err = 'Something went wrong while setting up. Please try again.'; }
}
$f = fn($k, $l, $t = 'text', $v = '', $hint = '', $x = 'required') => '<label>' . $l . "<input name=\"$k\" type=\"$t\" value=\"" . h($t === 'password' ? '' : $p($k, $v)) . "\" $x>" . ($hint ? "<small>$hint</small>" : '') . '</label>';
page('Set up', '<main class="card wide"><img src="logo.png" alt="P2P"><h1>Set up P2P Admin</h1><p>You do this once.</p>' .
  ($problems ? '<div class="err">' . implode('<br>', array_map('h', $problems)) . '</div>' : '') .
  '<form method="post" enctype="multipart/form-data"><h2>Database (from hPanel, Databases)</h2>' .
  $f('db', 'Database name', 'text', '', 'Example: u123456789_p2padmin') . $f('user', 'Database username') . $f('dbpass', 'Database password', 'password', '', '', 'required autocomplete="off"') . $f('host', 'Database host', 'text', 'localhost', 'Keep localhost on Hostinger.') .
  '<h2>Main admin (you)</h2>' . $f('name', 'Your name') . $f('login', 'Email or username') . $f('password', 'Password', 'password', '', 'At least 8 characters.', 'required minlength="8" autocomplete="new-password"') .
  '<h2>Data</h2>' . (is_file($seed) ? '<p style="margin-top:8px">Your current P2P Admin data is included and will be loaded.</p>' : '') .
  '<label>Backup file (optional)<input type="file" name="backup" accept=".json,application/json"><small>' . (is_file($seed) ? 'Choose a newer backup to use instead.' : 'A P2P Admin backup, to restore it here.') . '</small></label>' .
  ($err ? '<div class="err" role="alert">' . h($err) . '</div>' : '') . '<button>Install</button></form></main>');
