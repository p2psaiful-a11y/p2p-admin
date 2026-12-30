<?php
function page(string $title, string $body): never {
  security_headers("default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  header('Content-Type: text/html; charset=utf-8');
  echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . h($title) . ' · P2P Admin</title><link rel="icon" type="image/png" href="logo.png"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;grid-template-rows:1fr auto;gap:24px;place-items:center;padding:24px 14px;background:#f6f6f5;color:#0a0a0a;font:15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.card{width:100%;max-width:420px;background:#fff;border:1px solid #e6e6e4;border-radius:16px;padding:28px}.card.wide{max-width:560px}img{display:block;height:44px;margin:0 0 18px}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 0}p{margin:0 0 14px;color:#6b6b6b}
label{display:block;margin-top:14px;font-weight:600;font-size:13px}input{width:100%;margin-top:5px;padding:11px 12px;border:1px solid #cfcfcc;border-radius:10px;font:inherit;background:#fff;color:inherit}input:focus-visible,button:focus-visible{outline:2px solid #0a0a0a;outline-offset:2px}
button{width:100%;margin-top:22px;min-height:46px;border:0;border-radius:10px;background:#0a0a0a;color:#fff;font:600 15px/1 inherit;font-family:inherit;cursor:pointer}.err{background:#fdecea;color:#b42318;border-radius:10px;padding:10px 12px;margin:14px 0 0}.ok{background:#e9f6ee;color:#13693a;border-radius:10px;padding:10px 12px;margin:14px 0}button.link{margin-top:10px;min-height:36px;background:none;color:#0a0a0a;font-size:13.5px;text-decoration:underline}small{font-weight:400;color:#6b6b6b;display:block;margin-top:4px}a.btn{display:block;text-align:center;margin-top:18px;padding:13px;border-radius:10px;background:#0a0a0a;color:#fff;text-decoration:none;font-weight:600}footer{color:#6b6b6b;font-size:12.5px;text-align:center;text-wrap:balance}
</style></head><body>' . $body . '<footer>© 2026 P2P. All Rights Reserved. | Developed by Saiful Aran | Pears Brand Team.</footer></body></html>';
  exit;
}
