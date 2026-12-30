# P2P Admin for Hostinger (PHP + MySQL)

The version Saiful's team uses, self-hosted. The page (`app/app.html`) is the P2P Admin page that ran inside Claude;
`host.js` gives it the same data calls against `api.php`, and MySQL holds the data. It needs PHP 8.1+ and MySQL/MariaDB,
so it runs on any Hostinger web plan. The Next.js app in the repository root is an older version without the newer rules.

## Install
1. Upload the contents of this folder to the site's folder (for example the ppadmin subdomain's folder).
2. Create an empty MySQL database in hPanel.
3. Open the site. The setup page asks for the database and the main admin's login, then closes itself for good.
   A P2P Admin backup can be loaded there. If `inc/import.json` exists it is used, then deleted.

## Update
Replace every file except `inc/config.php`, `inc/mailbox.php` and `storage/`.

## Backup
Settings > Download backup saves all records as JSON (no passwords, scans or profile photos). Only the main admin's
backup includes the activity log. Attached scans are in `storage/`.
Hostinger's own backups cover both files and database.

## Lost main admin password
Create `inc/reset.txt` holding only the new password, then open `login.php`. The file is deleted after use.

## Email verification
The main admin sets the sending mailbox and turns this on under Settings > Email verification. It is off until then.
When on, a user's first sign-in needs a 6-digit code sent to the email an admin entered for them. A changed address is
verified again. The main admin is never asked. An Admin can press Mark verified in the users list if an email doesn't arrive.
People already signed in stay signed in and are asked at their next sign-in. The mailbox password is in
`inc/mailbox.php` on the server only; it is not in backups. If sending breaks, turn the check off in Settings.

## Permissions
Only the main admin (the account made during setup) can see the activity log. The server does not send it to anyone else.
Everyone sets their own profile photo under My account, and every signed-in user can see it.
`inc/lib.php` checks every read and write on the server: executives see only their concern, managers cannot edit or
delete, only admins can, request history and the activity log can only grow, and approval needs the HOD scan.
While a request is processed, managers can only add costs, stock and processing details; the requested items, the approved
amount and the HOD copy stay as approved. A manager's approval limit also applies when the approved amount is left blank.
